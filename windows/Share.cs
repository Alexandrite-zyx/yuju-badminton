using System;
using System.Reflection;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal sealed class Wireless {
    internal readonly IPAddress Address, Mask;
    internal readonly string Name;
    internal readonly int Rank;
    internal Wireless(IPAddress address, IPAddress mask, string name,int rank) {
        Address=address; Mask=mask; Name=name; Rank=rank;
    }
    public override string ToString() { return Name+"   ·   "+Address; }
    private static bool Private(IPAddress address) {
        if(address.AddressFamily!=AddressFamily.InterNetwork)return false;
        byte[] a=address.GetAddressBytes();
        return a[0]==10 || (a[0]==192 && a[1]==168) || (a[0]==172 && a[1]>=16 && a[1]<=31);
    }
    internal bool Accepts(IPAddress peer) {
        if(peer.AddressFamily!=AddressFamily.InterNetwork)return false;
        if(IPAddress.IsLoopback(Address)) return IPAddress.IsLoopback(peer);
        if(!Private(peer))return false;
        var a=Address.GetAddressBytes();var b=peer.GetAddressBytes();var m=Mask.GetAddressBytes();
        for(int i=0;i<4;i++) if((a[i]&m[i])!=(b[i]&m[i])) return false;
        return true;
    }
    internal static List<Wireless> Choices() {
        List<Wireless> result=new List<Wireless>();
        foreach(NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces()) {
            if(ni.OperationalStatus!=OperationalStatus.Up)continue;
            bool wifi=ni.NetworkInterfaceType==NetworkInterfaceType.Wireless80211;
            if(!wifi && ni.NetworkInterfaceType!=NetworkInterfaceType.Ethernet &&
                ni.NetworkInterfaceType!=NetworkInterfaceType.GigabitEthernet && ni.NetworkInterfaceType!=NetworkInterfaceType.FastEthernetT)continue;
            try {
                IPInterfaceProperties prop=ni.GetIPProperties();
                int rank=(wifi?4:0)+(prop.GatewayAddresses.Count>0?2:0);
                foreach(UnicastIPAddressInformation ua in prop.UnicastAddresses) {
                    if(!Private(ua.Address)||ua.IPv4Mask==null||ua.IPv4Mask.Equals(IPAddress.Any))continue;
                    result.Add(new Wireless(ua.Address,ua.IPv4Mask,ni.Name,rank));
                }
            }catch(NetworkInformationException){}catch(NotSupportedException){}
        }
        result.Sort(delegate(Wireless a,Wireless b){return b.Rank.CompareTo(a.Rank);});
        return result;
    }
}
internal sealed class EventFile {
    internal string Label, Payload;
    internal static EventFile Parse(string text) {
        var json=new JavaScriptSerializer{MaxJsonLength=16000000,RecursionLimit=48};
        var root=json.DeserializeObject(text) as Dictionary<string,object>;
        if(root==null || !root.ContainsKey("version") || (!Object.Equals(root["version"],2)&&!Object.Equals(root["version"],3)))
            throw new InvalidDataException();
        var data=(Dictionary<string,object>)root["data"];
        var settings=(Dictionary<string,object>)data["settings"];
        var players=(object[])data["players"];var matches=(object[])data["matches"];
        string title=settings["title"] as string;
        if(String.IsNullOrWhiteSpace(title)||title.Length>32||players.Length<4||players.Length>64||matches.Length<1||matches.Length>720)throw new InvalidDataException();
        int done=0;
        foreach(var m in matches) {
            var row=(Dictionary<string,object>)m;
            if(row.ContainsKey("score")&&row["score"]!=null)done++;
        }
        var outgoing=new Dictionary<string,object>();
        foreach(string k in new string[]{"settings","players","matches","liveStarts","overrides"})
            if(data.ContainsKey(k))outgoing[k]=data[k];
        string payload=Convert.ToBase64String(Encoding.UTF8.GetBytes(json.Serialize(outgoing)));
        return new EventFile{Label=title.Replace("\n"," ").Replace("\r"," ")+"  ·  "+players.Length+" 人  ·  已记 "+done+"/"+matches.Length+" 场",Payload=payload};
    }
    internal static EventFile Open(string path) {
        if(!String.Equals(Path.GetExtension(path),".json",StringComparison.OrdinalIgnoreCase)||new FileInfo(path).Length>16000000)throw new InvalidDataException();
        return Parse(File.ReadAllText(path,Encoding.UTF8));
    }
}
internal sealed class Share : IDisposable {
    private static string Resource(string key) {
        using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(key))
        using(var r=new StreamReader(s,Encoding.UTF8)){return r.ReadToEnd();}
    }
    internal static byte[] Page(EventFile ev) {
        string app=Resource("yuju.html"),script=Resource("transfer.js");
        string bridge=script.Replace("__YUJU_SNAPSHOT__",ev==null?"":ev.Payload);
        return Encoding.UTF8.GetBytes(app.Replace("</body>","<script>\n"+bridge+"\n</script></body>"));
    }
    private readonly TcpListener listener;
    private readonly Wireless net;
    private readonly string path,host;
    private readonly byte[] body;
    private readonly System.Diagnostics.Stopwatch lifetime=System.Diagnostics.Stopwatch.StartNew();
    private bool Active {get{return !stopped && lifetime.Elapsed.TotalSeconds<900;}}
    private volatile bool stopped;
    private int sent,active;
    internal int Sent { get { return Interlocked.CompareExchange(ref sent,0,0); } }
    internal string Url {get{return "http://"+host+path;}}
    internal Share(Wireless network,EventFile ev) {
        net=network; body=Page(ev);
        byte[] key=new byte[16];
        using(var rng=new RNGCryptoServiceProvider()){rng.GetBytes(key);}
        path="/"+BitConverter.ToString(key).Replace("-","").ToLowerInvariant()+"/";
        // A stable port keeps the same phone-browser storage across sessions.
        listener=new TcpListener(net.Address,18793);
        listener.ExclusiveAddressUse=true;
        listener.Start(10);
        host=net.Address+":"+((IPEndPoint)listener.LocalEndpoint).Port;
        var t=new Thread(Listen);t.IsBackground=true;t.Start();
    }
    public void Dispose(){
        if(!stopped){stopped=true;listener.Stop();}
    }
    private void Listen(){
        while(!stopped){
            try {
                var client=listener.AcceptTcpClient();
                if(!Active||!net.Accepts(((IPEndPoint)client.Client.RemoteEndPoint).Address)||active>=8){client.Close();continue;}
                Interlocked.Increment(ref active);
                ThreadPool.QueueUserWorkItem(Respond,client);
            }catch(ObjectDisposedException){return;} catch(SocketException){if(!stopped)Thread.Sleep(150);}
             catch(InvalidOperationException){return;}
        }
    }
    private void Respond(object item){
        try {
            using(var client=(TcpClient)item){
                client.ReceiveTimeout=3000;client.SendTimeout=6000;
                using(var stream=client.GetStream()) {
                    byte[] buf=new byte[8192];
                    int n=0;string request="";var timer=System.Diagnostics.Stopwatch.StartNew();
                    while(!stopped&&n<buf.Length&&timer.ElapsedMilliseconds<4000){
                        int more=stream.Read(buf,n,buf.Length-n);if(more<=0)return;
                        n+=more;request=Encoding.ASCII.GetString(buf,0,n);
                        if(request.Contains("\r\n\r\n"))break;
                    }
                    if(!Active||!request.Contains("\r\n\r\n"))return;
                    var lines=request.Split(new string[]{"\r\n"},StringSplitOptions.None);
                    bool exactHost=false;
                    foreach(string line in lines){
                        if(line.Length==0)break;
                        if(line.StartsWith("Host:",StringComparison.OrdinalIgnoreCase)){
                            if(line.Substring(5).Trim()!=host||exactHost)return;
                            exactHost=true;
                        }
                    }
                    var parts=lines[0].Split(' ');
                    bool head=parts.Length==3&&parts[0]=="HEAD";
                    bool ok=exactHost&&parts.Length==3&&(parts[0]=="GET"||head)&&parts[1]==path&&(parts[2]=="HTTP/1.1"||parts[2]=="HTTP/1.0");
                    string hdr="HTTP/1.1 "+(ok?"200 OK":"404 Not Found")+"\r\nConnection: close\r\n"+
                        "Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\n"+
                        "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\r\n"+
                        "Content-Type: text/html; charset=UTF-8\r\nContent-Length: "+(ok?body.Length:0)+"\r\n\r\n";
                    var h=Encoding.ASCII.GetBytes(hdr);stream.Write(h,0,h.Length);
                    if(Active&&ok&&!head){
                        stream.Write(body,0,body.Length);stream.Flush();Interlocked.Increment(ref sent);
                    }
                }
            }
        }catch(IOException){}catch(SocketException){}catch(ObjectDisposedException){}catch(InvalidOperationException){}
        finally{Interlocked.Decrement(ref active);}
    }
}
