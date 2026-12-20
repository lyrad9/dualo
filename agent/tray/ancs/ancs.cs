// Dualo ANCS helper: reads the iPhone's notifications over Bluetooth LE (Apple Notification
// Center Service), the way smartwatches do. The PC is the GATT client; the iPhone must be paired
// with the PC in Windows' Bluetooth settings, and allow "Share system notifications".
//
// Output: one JSON object per line on stdout.
//   {"t":"status","state":"searching|connecting|connected|no-ancs|denied|error","device":"...","detail":"..."}
//   {"t":"note","event":"added|modified|removed","uid":12,"category":4,"app":"net.whatsapp.WhatsApp",
//    "appName":"WhatsApp","title":"...","subtitle":"...","message":"...","date":"20261125T101500"}
// Usage: ancs.exe [list | <part of the device name>]
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Enumeration;
using Windows.Foundation;
using Windows.Storage.Streams;

static class Ancs
{
    static readonly Guid Service = new Guid("7905F431-B5CE-4E99-A40F-4B1E122D00D0");
    static readonly Guid NotificationSource = new Guid("9FBF120D-6301-42D9-8C58-25E699A21DBD");
    static readonly Guid ControlPoint = new Guid("69D1D8F3-45E1-49A8-9821-9BBDFDAAD9D9");
    static readonly Guid DataSource = new Guid("22EAC6E9-24D6-4BB5-BE44-B36ACE7C7BFB");

    static readonly object OutLock = new object();
    static GattCharacteristic cp;
    static readonly List<byte> pending = new List<byte>();
    static readonly Dictionary<uint, int> categories = new Dictionary<uint, int>();
    static readonly Dictionary<string, string> appNames = new Dictionary<string, string>();
    static readonly Queue<byte[]> commands = new Queue<byte[]>();
    static bool busy;
    static string deviceName = "";

    static string Esc(string s)
    {
        if (s == null) return "";
        var b = new StringBuilder();
        foreach (var c in s)
        {
            if (c == '"' || c == '\\') { b.Append('\\'); b.Append(c); }
            else if (c < 0x20) b.Append(string.Format("\\u{0:x4}", (int)c));
            else b.Append(c);
        }
        return b.ToString();
    }

    static void Emit(string json) { lock (OutLock) { Console.Out.WriteLine(json); Console.Out.Flush(); } }

    static void Status(string state, string detail)
    {
        Emit("{\"t\":\"status\",\"state\":\"" + state + "\",\"device\":\"" + Esc(deviceName) + "\",\"detail\":\"" + Esc(detail) + "\"}");
    }

    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        try { return Run(args).GetAwaiter().GetResult(); }
        catch (Exception e) { Status("error", e.Message); return 1; }
    }

    static async Task<int> Run(string[] args)
    {
        string want = args.Length > 0 ? args[0] : "iPhone";
        if (want == "list")
        {
            var all = await DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true));
            foreach (var d in all) Emit("{\"t\":\"device\",\"name\":\"" + Esc(d.Name) + "\",\"id\":\"" + Esc(d.Id) + "\"}");
            return 0;
        }
        while (true)
        {
            try { await Session(want); }
            catch (Exception e) { Status("error", e.Message); }
            Thread.Sleep(10000); // the iPhone went away: try again later
        }
    }

    static async Task Session(string want)
    {
        Status("searching", "");
        var paired = await DeviceInformation.FindAllAsync(BluetoothLEDevice.GetDeviceSelectorFromPairingState(true));
        var info = paired.FirstOrDefault(d => d.Name.IndexOf(want, StringComparison.OrdinalIgnoreCase) >= 0)
                   ?? paired.FirstOrDefault(d => d.Name.IndexOf("iPhone", StringComparison.OrdinalIgnoreCase) >= 0);
        if (info == null) { Status("searching", "Aucun iPhone appairé en Bluetooth avec ce PC."); return; }
        deviceName = info.Name;
        Status("connecting", "");
        var dev = await BluetoothLEDevice.FromIdAsync(info.Id);
        if (dev == null) { Status("error", "Appareil introuvable."); return; }

        var services = await dev.GetGattServicesForUuidAsync(Service, BluetoothCacheMode.Uncached);
        if (services.Status != GattCommunicationStatus.Success || services.Services.Count == 0)
        {
            Status(services.Status == GattCommunicationStatus.AccessDenied ? "denied" : "no-ancs",
                "Service de notifications introuvable (" + services.Status + "). Sur l'iPhone : Réglages › Bluetooth › (i) à côté du PC › « Partager les notifications système ».");
            dev.Dispose();
            return;
        }
        var svc = services.Services[0];
        var ns = await Char(svc, NotificationSource);
        cp = await Char(svc, ControlPoint);
        var ds = await Char(svc, DataSource);
        if (ns == null || cp == null || ds == null) { Status("no-ancs", "Caractéristiques ANCS incomplètes."); dev.Dispose(); return; }

        OnValue(ds, OnData); // subscribe to Data Source first, as Apple asks
        var r1 = await ds.WriteClientCharacteristicConfigurationDescriptorAsync(GattClientCharacteristicConfigurationDescriptorValue.Notify);
        OnValue(ns, OnNotification);
        var r2 = await ns.WriteClientCharacteristicConfigurationDescriptorAsync(GattClientCharacteristicConfigurationDescriptorValue.Notify);
        if (r1 != GattCommunicationStatus.Success || r2 != GattCommunicationStatus.Success)
        {
            Status("denied", "L'iPhone refuse le partage des notifications (" + r1 + "/" + r2 + "). Accepte la demande sur l'iPhone, ou active « Partager les notifications système » pour ce PC.");
            dev.Dispose();
            return;
        }
        Status("connected", "");
        var lost = new TaskCompletionSource<bool>();
        TypedEventHandler<BluetoothLEDevice, object> onStatus = (s, e) => { if (s.ConnectionStatus == BluetoothConnectionStatus.Disconnected) lost.TrySetResult(true); };
        dev.ConnectionStatusChanged += onStatus;
        await lost.Task;
        Status("searching", "iPhone déconnecté.");
        dev.Dispose();
    }

    static void OnValue(GattCharacteristic c, TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs> handler)
    {
        c.ValueChanged += handler;
    }

    static async Task<GattCharacteristic> Char(GattDeviceService svc, Guid id)
    {
        var r = await svc.GetCharacteristicsForUuidAsync(id, BluetoothCacheMode.Uncached);
        return r.Status == GattCommunicationStatus.Success && r.Characteristics.Count > 0 ? r.Characteristics[0] : null;
    }

    // ---------- Notification Source: 8 bytes per event ----------
    static void OnNotification(GattCharacteristic c, GattValueChangedEventArgs e)
    {
        var b = e.CharacteristicValue.ToArray();
        if (b.Length < 8) return;
        int eventId = b[0];
        int flags = b[1];
        int category = b[2];
        uint uid = BitConverter.ToUInt32(b, 4);
        if ((flags & 0x04) != 0) return; // pre-existing notification at connection: skip the backlog
        if (eventId == 2)
        {
            Emit("{\"t\":\"note\",\"event\":\"removed\",\"uid\":" + uid + "}");
            return;
        }
        lock (categories) categories[uid] = category;
        // Get Notification Attributes: AppIdentifier, Title(128), Subtitle(64), Message(512), Date
        var cmd = new List<byte> { 0 };
        cmd.AddRange(BitConverter.GetBytes(uid));
        cmd.Add(0);
        cmd.Add(1); cmd.AddRange(BitConverter.GetBytes((ushort)128));
        cmd.Add(2); cmd.AddRange(BitConverter.GetBytes((ushort)64));
        cmd.Add(3); cmd.AddRange(BitConverter.GetBytes((ushort)512));
        cmd.Add(5);
        Send(cmd.ToArray(), eventId == 0 ? "added" : "modified");
    }

    static readonly Queue<string> eventKinds = new Queue<string>();

    static void Send(byte[] cmd, string kind)
    {
        lock (commands)
        {
            commands.Enqueue(cmd);
            eventKinds.Enqueue(kind);
            if (busy) return;
            busy = true;
        }
        Next();
    }

    static async void Next()
    {
        byte[] cmd;
        lock (commands)
        {
            if (commands.Count == 0) { busy = false; return; }
            cmd = commands.Peek();
        }
        try
        {
            var st = await cp.WriteValueAsync(cmd.AsBuffer(), GattWriteOption.WriteWithResponse);
            if (st != GattCommunicationStatus.Success) Done();
        }
        catch { Done(); }
    }

    static void Done()
    {
        lock (commands)
        {
            if (commands.Count > 0) { commands.Dequeue(); eventKinds.Dequeue(); }
            pending.Clear();
        }
        Next();
    }

    // ---------- Data Source: answers, possibly split over several packets ----------
    static void OnData(GattCharacteristic c, GattValueChangedEventArgs e)
    {
        lock (commands)
        {
            pending.AddRange(e.CharacteristicValue.ToArray());
            if (commands.Count == 0) { pending.Clear(); return; }
            var cmd = commands.Peek();
            var buf = pending.ToArray();
            Dictionary<int, string> attrs;
            if (cmd[0] == 0)
            {
                // [0][uid x4] then (id, len16, value) for the 5 attributes asked
                if (!Parse(buf, 5, 5, out attrs)) return;
                uint uid = BitConverter.ToUInt32(buf, 1);
                string kind = eventKinds.Peek();
                string app;
                attrs.TryGetValue(0, out app);
                int cat;
                lock (categories) categories.TryGetValue(uid, out cat);
                string title, sub, msg, date;
                attrs.TryGetValue(1, out title); attrs.TryGetValue(2, out sub); attrs.TryGetValue(3, out msg); attrs.TryGetValue(5, out date);
                string name;
                bool known;
                lock (appNames) known = appNames.TryGetValue(app ?? "", out name);
                Emit("{\"t\":\"note\",\"event\":\"" + kind + "\",\"uid\":" + uid + ",\"category\":" + cat + ",\"app\":\"" + Esc(app) +
                     "\",\"appName\":\"" + Esc(known ? name : "") + "\",\"title\":\"" + Esc(title) + "\",\"subtitle\":\"" + Esc(sub) +
                     "\",\"message\":\"" + Esc(msg) + "\",\"date\":\"" + Esc(date) + "\"}");
                commands.Dequeue(); eventKinds.Dequeue(); pending.Clear();
                if (!known && !string.IsNullOrEmpty(app))
                {
                    // Get App Attributes: DisplayName, once per app
                    var a = new List<byte> { 1 };
                    a.AddRange(Encoding.UTF8.GetBytes(app)); a.Add(0); a.Add(0);
                    commands.Enqueue(a.ToArray()); eventKinds.Enqueue("app");
                }
            }
            else
            {
                // [1][app id, NUL] then (id, len16, value)
                int end = Array.IndexOf(buf, (byte)0, 1);
                if (end < 0) return;
                if (!Parse(buf, end + 1, 1, out attrs)) return;
                string app = Encoding.UTF8.GetString(buf, 1, end - 1);
                string name;
                attrs.TryGetValue(0, out name);
                lock (appNames) appNames[app] = name ?? "";
                Emit("{\"t\":\"app\",\"app\":\"" + Esc(app) + "\",\"appName\":\"" + Esc(name) + "\"}");
                commands.Dequeue(); eventKinds.Dequeue(); pending.Clear();
            }
        }
        Next();
    }

    static bool Parse(byte[] buf, int start, int count, out Dictionary<int, string> attrs)
    {
        attrs = new Dictionary<int, string>();
        int i = start;
        for (int n = 0; n < count; n++)
        {
            if (i + 3 > buf.Length) return false;
            int id = buf[i];
            int len = buf[i + 1] | (buf[i + 2] << 8);
            if (i + 3 + len > buf.Length) return false;
            attrs[id] = Encoding.UTF8.GetString(buf, i + 3, len);
            i += 3 + len;
        }
        return true;
    }
}
