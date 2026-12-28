using System;
using System.Drawing;
using System.Windows.Forms;
using System.Net.Sockets;
using System.Net.NetworkInformation;
using System.Reflection;
using System.Diagnostics;
using System.Threading;
[assembly: AssemblyTitle("羽局 · 手机扫码")]
[assembly: AssemblyDescription("在同一局域网内把羽局轮转赛打开到手机上")]
[assembly: AssemblyProduct("羽局")]
[assembly: AssemblyVersion("1.0.0.0")]

internal sealed class Launcher : Form {
    static readonly Color Ink=Color.FromArgb(23,51,44),Muted=Color.FromArgb(79,105,97),Green=Color.FromArgb(0,119,85),
        Light=Color.FromArgb(235,247,241),Dark=Color.FromArgb(6,66,55),Paper=Color.FromArgb(245,248,246);
    readonly ComboBox networks=new ComboBox();
    readonly PictureBox picture=new PictureBox();
    readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
    readonly Stopwatch watch=new Stopwatch();
    readonly Label status,notice,chosen,help,expiry;
    readonly Button start,refresh,file,clear,link;
    Share server;
    EventFile selected;
    readonly string waiting="等待生成二维码";
    static Font Face(int px,bool bold){
        return new Font("Microsoft YaHei UI",px,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);
    }
    static T Place<T>(Control parent,T el,int x,int y,int w,int h) where T:Control {
        el.SetBounds(x,y,w,h);parent.Controls.Add(el);return el;
    }
    static Label TextAt(Control parent,string text,int x,int y,int w,int h,int size,Color color,bool bold=false) {
        return Place(parent,new Label{Text=text,Font=Face(size,bold),ForeColor=color,BackColor=Color.Transparent,
           TextAlign=ContentAlignment.MiddleLeft,UseMnemonic=false,AutoEllipsis=true},x,y,w,h);
    }
    static Button ActionAt(Control parent,string text,int x,int y,int w,int h,EventHandler action,bool accent=false) {
        var b=Place(parent,new Button{Text=text,UseVisualStyleBackColor=false,BackColor=accent?Green:Light,
          ForeColor=accent?Color.White:Dark,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand,Font=Face(accent?16:14,true)},x,y,w,h);
        b.FlatAppearance.BorderSize=0;b.Click+=action;return b;
    }
    internal Launcher(){
        SuspendLayout();AutoScaleMode=AutoScaleMode.None;
        Text="羽局 · 手机扫码";ClientSize=new Size(812,562);Font=Face(14,false);BackColor=Paper;
        StartPosition=FormStartPosition.CenterScreen;FormBorderStyle=FormBorderStyle.FixedSingle;
        MaximizeBox=false;ShowIcon=false;
        var header=Place(this,new Panel{BackColor=Dark},0,0,812,94);
        TextAt(header,"羽局   /   手机扫码",26,11,410,39,25,Color.White,true);
        TextAt(header,"电脑和手机连接同一个可信 Wi-Fi，用手机相机扫描右侧二维码。",28,48,644,31,15,Color.FromArgb(206,237,223));
        status=TextAt(header,"尚未开启",630,24,152,40,15,Color.FromArgb(205,250,158),true);
        status.TextAlign=ContentAlignment.MiddleRight;
        var left=Place(this,new Panel{BackColor=Color.White},22,112,437,390);
        TextAt(left,"1   选择电脑网络",20,14,340,30,17,Ink,true);
        networks.DropDownStyle=ComboBoxStyle.DropDownList;networks.Font=Face(15,false);networks.DropDownWidth=400;
        Place(left,networks,22,56,318,32);
        refresh=ActionAt(left,"刷新",349,54,66,30,delegate{Scan();});
        notice=TextAt(left,"",21,86,397,30,13,Muted);
        TextAt(left,"2   带上当前活动",20,123,205,30,17,Ink,true);
        TextAt(left,"可选",187,124,110,30,13,Muted);
        TextAt(left,"在电脑版羽局中点「导出 → 下载备份」。\n选择该 JSON 文件，手机只接收本次活动。",21,154,399,54,14,Muted);
        file=ActionAt(left,"选择活动备份",22,218,151,36,PickFile);
        clear=ActionAt(left,"清除选择",184,218,108,36,delegate{selected=null;UpdateSelected();});
        chosen=TextAt(left,"",21,259,394,39,13,Muted);
        start=ActionAt(left,"生成手机二维码",22,315,393,49,Toggle,true);
        var right=Place(this,new Panel{BackColor=Color.White},475,112,315,390);
        expiry=TextAt(right,waiting,10,10,295,30,15,Green,true);expiry.TextAlign=ContentAlignment.MiddleCenter;
        picture.BackColor=Paper;picture.SizeMode=PictureBoxSizeMode.CenterImage;
        picture.Paint+=delegate(object sender,PaintEventArgs e){
            if(picture.Image!=null)return;
            using(var pen=new Pen(Color.FromArgb(151,193,173),4)){
                foreach(int x in new int[]{49,139})foreach(int y in new int[]{49,139}){
                    if(x==139&&y==139)continue;
                    e.Graphics.DrawRectangle(pen,x,y,58,58);e.Graphics.DrawRectangle(pen,x+17,y+17,24,24);
                }
                e.Graphics.DrawLine(pen,140,140,160,140);e.Graphics.DrawLine(pen,174,140,196,140);
                e.Graphics.DrawLine(pen,140,156,140,196);e.Graphics.DrawLine(pen,158,159,196,159);
                e.Graphics.DrawLine(pen,160,172,160,196);e.Graphics.DrawLine(pen,180,180,196,180);
                e.Graphics.DrawLine(pen,196,178,196,196);
            }
        };
        Place(right,picture,34,45,246,246);
        help=TextAt(right,"",12,292,291,53,13,Muted);help.TextAlign=ContentAlignment.MiddleCenter;
        link=ActionAt(right,"复制手机链接",69,349,176,31,CopyLink);
        TextAt(this,"手机单独保存，不与电脑同步。关窗即停止分享，离开球馆前请在手机上下载备份。",24,507,771,26,14,Ink,true);
        TextAt(this,"仅限可信局域网使用。HTTP 明文传输，看到二维码的同网设备也能打开，请勿公开二维码。",24,531,774,23,13,Muted);
        timer.Interval=1000;timer.Tick+=TickClock;
        FormClosed+=delegate{StopShare();timer.Dispose();};
        UpdateSelected();Idle();ResumeLayout();
        Shown+=delegate{Scan();};
    }
    void Scan(){
        networks.Items.Clear();
        try { foreach(var item in Wireless.Choices())networks.Items.Add(item); }
        catch(NetworkInformationException){}
        if(networks.Items.Count>0)networks.SelectedIndex=0;
        start.Enabled=networks.SelectedItem!=null;
        notice.Text=start.Enabled?"有多个地址时，请选和手机在同一网络的网卡。":"未找到可用网络，请连接 Wi-Fi 后点「刷新」。";
    }
    void PickFile(object sender,EventArgs e) {
        using(var box=new OpenFileDialog{Title="选择羽局下载的活动备份",Filter="羽局备份 (*.json)|*.json",CheckFileExists=true,Multiselect=false,RestoreDirectory=true}){
            if(box.ShowDialog(this)!=DialogResult.OK)return;
            try {selected=EventFile.Open(box.FileName);UpdateSelected();}
            catch(Exception){MessageBox.Show(this,"请选择羽局「导出 → 下载备份」保存的 JSON 文件。","无法读取备份",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
        }
    }
    void UpdateSelected(){
        chosen.Text=selected==null?"不选备份时，打开手机版羽局或手机上次保存的活动。":selected.Label;
        chosen.ForeColor=selected==null?Muted:Green;
        clear.Enabled=selected!=null&&server==null;
    }
    void Idle(){
        status.Text="尚未开启";expiry.Text=waiting;picture.BackColor=Paper;
        start.Text="生成手机二维码";start.BackColor=Green;link.Enabled=false;
        networks.Enabled=refresh.Enabled=file.Enabled=true;UpdateSelected();
        help.Text="选好网络后，点「生成手机二维码」。\n手机无需安装应用。";
    }
    void StopShare(){
        timer.Stop();watch.Reset();
        if(server!=null){server.Dispose();server=null;}
        var old=picture.Image;picture.Image=null;if(old!=null)old.Dispose();
        Idle();
    }
    void Toggle(object sender,EventArgs e) {
        if(server!=null){StopShare();return;}
        var net=networks.SelectedItem as Wireless;if(net==null)return;
        try{
            server=new Share(net,selected);
            picture.Image=Qr.Render(server.Url,6);picture.BackColor=Color.White;
            start.Text="停止分享";start.BackColor=Dark;
            networks.Enabled=refresh.Enabled=file.Enabled=clear.Enabled=false;link.Enabled=true;
            watch.Start();TickClock(null,null);timer.Start();
        }catch(Exception ex){
            StopShare();
            MessageBox.Show(this,ex is SocketException?"无法开启当前网络。请确认没有重复打开扫码器，刷新网络后重试。":"扫码器启动失败，请重新打开。\n"+ex.Message,"羽局",MessageBoxButtons.OK,MessageBoxIcon.Warning);
        }
    }
    void TickClock(object sender,EventArgs e){
        if(server==null)return;
        int left=900-(int)watch.Elapsed.TotalSeconds;
        if(left<=0){StopShare();expiry.Text="二维码已过期";return;}
        status.Text=server.Sent>0?"已发送页面":"等待扫码";
        expiry.Text="扫码有效期   "+(left/60).ToString("00")+":"+(left%60).ToString("00");
        help.Text=server.Sent>0?"请保留手机上的页面。关闭或刷新后，\n可能需要重新生成二维码并扫码。":
            "用手机相机扫码，在浏览器打开。\n若无法连接，请检查两台设备能否互访。";
    }
    void CopyLink(object sender,EventArgs e){
        if(server==null)return;
        try{Clipboard.SetText(server.Url);MessageBox.Show(this,"已复制。请只在同一网络内发给自己的手机。","羽局");}
        catch(System.Runtime.InteropServices.ExternalException){MessageBox.Show(this,"无法复制链接，请直接扫码。","羽局");}
    }
    [STAThread] static void Main() {
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Launcher());
    }
}
