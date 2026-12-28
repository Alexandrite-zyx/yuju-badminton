using System;
using System.Text;
using System.Net;
using System.Linq;
using System.Threading;
internal static class PhoneTest {
    static void Check(bool b,string msg){if(!b)throw new Exception(msg);}
    static byte[] Fetch(string url,int expect){
        using(var client=new WebClient{Proxy=null}){
            try {
                var bytes=client.DownloadData(url);
                Check(expect==200,"unexpected success");
                Check(client.ResponseHeaders.Get("Cache-Control")=="no-store","cache");
                return bytes;
            }catch(WebException error){
                using(var response=(HttpWebResponse)error.Response){
                    if(response==null&&expect==0)return null;
                    Check(response!=null&&(int)response.StatusCode==expect,"expected status "+expect);
                }
                return null;
            }
        }
    }
    public static int Main(){
        try{
            var gates=new Wireless(IPAddress.Parse("192.168.38.5"),IPAddress.Parse("255.255.255.0"),"test",0);
            Check(gates.Accepts(IPAddress.Parse("192.168.38.6")),"same subnet");
            Check(!gates.Accepts(IPAddress.Parse("192.168.39.6")),"different subnet");
            Check(!gates.Accepts(IPAddress.Parse("192.169.38.5")),"external");
            Check(!gates.Accepts(IPAddress.IPv6Loopback),"ipv6");
            // Use a synthetic backup. No participants, scores or archives are read from disk.
            var ev=EventFile.Parse(@"{
                ""version"":3,
                ""data"":{
                    ""settings"":{""title"":""周末 · 示例""},
                    ""players"":[{""id"":""a""},{""id"":""b""},{""id"":""c""},{""id"":""d""}],
                    ""matches"":[{""r"":0,""c"":0,""a"":[""a"",""b""],""b"":[""c"",""d""],""score"":[21,15]}],
                    ""liveStarts"":{""0"":1234567890123},
                    ""history"":[""电脑历史""],
                    ""book"":[""电脑名单""]
                }
            }");
            var payload=Encoding.UTF8.GetString(Convert.FromBase64String(ev.Payload));
            Check(!payload.Contains("电脑历史")&&!payload.Contains("电脑名单")&&!payload.Contains("\"book\"")&&!payload.Contains("\"history\""),"private data");
            Check(payload.Contains("周末")&&payload.Contains("[21,15]")&&payload.Contains("liveStarts"),"incomplete payload");
            Check(ev.Label.Contains("已记 1/"),"score summary");
            var net=new Wireless(IPAddress.Loopback,IPAddress.Parse("255.0.0.0"),"test",0);
            string oldUrl;
            using(var s=new Share(net,ev)){
                oldUrl=s.Url;
                using(var qr=Qr.Render(oldUrl,6)){Check(qr.Width==246&&qr.Height==246,"qr");}
                Fetch(new Uri(new Uri(s.Url),"/").ToString(),404);
                Fetch(s.Url+"junk",404);
                Check(s.Sent==0,"sent early");
                var bytes=Fetch(s.Url,200);
                Check(bytes.SequenceEqual(Share.Page(ev)),"truncated");
                var page=Encoding.UTF8.GetString(bytes);
                Check(!page.Contains("__YUJU_SNAPSHOT__")&&page.Contains("载入本次活动")&&page.Contains(ev.Payload),"no bridge");
                Check(SpinWait.SpinUntil(()=>s.Sent==1,1000),"no page");
            }
            Console.WriteLine("PASS subnet, private data, QR shape, route checks, full page & scores");
            using(var s=new Share(net,null)){
                Check(oldUrl!=s.Url,"key reused");
                Fetch(oldUrl,404);
                Check(Fetch(s.Url,200).SequenceEqual(Share.Page(null)),"default page");
            }
            Fetch(oldUrl,0);
            Console.WriteLine("PASS immediate restart, key expiry, default page and stop");
            return 0;
        }catch(Exception e){Console.Error.WriteLine(e.GetType().ToString()+" "+e.Message);Console.Error.WriteLine(e.StackTrace);return 1;}
    }
}
