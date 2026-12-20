// Dualo laser pointer: a glowing red dot drawn above everything (the presentation), which lets
// clicks go through. Commands on stdin, one per line:
//   move <x> <y>   position as a fraction (0..1) of the screen showing the active window
//   hide           hide the dot
//   quit
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

static class Laser
{
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();

    class Dot : Form
    {
        const int D = 46;
        public Dot()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            Width = D; Height = D;
            BackColor = Color.Magenta;
            TransparencyKey = Color.Magenta;
            DoubleBuffered = true;
        }
        // Transparent to clicks + not in Alt+Tab + never takes the focus (TransparencyKey makes it layered).
        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= 0x20 | 0x80 | 0x08000000;
                return cp;
            }
        }
        protected override bool ShowWithoutActivation { get { return true; } }
        protected override void OnPaint(PaintEventArgs e)
        {
            // Solid colours only: anything half-transparent would mix with the "invisible" magenta.
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.None;
            Ring(g, 13, Color.FromArgb(150, 0, 0));
            Ring(g, 10, Color.FromArgb(220, 20, 20));
            Ring(g, 7, Color.FromArgb(255, 70, 60));
            Ring(g, 3, Color.FromArgb(255, 230, 220));
        }
        static void Ring(Graphics g, int r, Color c)
        {
            using (var b = new SolidBrush(c)) g.FillEllipse(b, D / 2 - r, D / 2 - r, r * 2, r * 2);
        }
        public void MoveTo(double fx, double fy)
        {
            var screen = Screen.FromHandle(GetForegroundWindow());
            var a = screen.Bounds;
            int x = a.Left + (int)(Math.Max(0, Math.Min(1, fx)) * a.Width) - D / 2;
            int y = a.Top + (int)(Math.Max(0, Math.Min(1, fy)) * a.Height) - D / 2;
            Location = new Point(x, y);
            if (!Visible) Show();
            TopMost = true;
        }
    }

    static void Log(string m)
    {
        try { System.IO.File.AppendAllText(System.IO.Path.Combine(System.IO.Path.GetTempPath(), "dualo-laser.log"), DateTime.Now.ToString("HH:mm:ss.fff") + " " + m + Environment.NewLine); } catch { }
    }

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        var dot = new Dot();
        var handle = dot.Handle; // create the window now, so Invoke works from the reader thread
        var reader = new Thread(() =>
        {
            string line;
            // UTF-8, and a BOM at the start is skipped (detectEncodingFromByteOrderMarks).
            var stdin = new System.IO.StreamReader(Console.OpenStandardInput(), new System.Text.UTF8Encoding(false), true);
            while ((line = stdin.ReadLine()) != null)
            {
                var p = line.Replace("ï»¿", "").Trim().TrimStart('﻿').Split(' ');
                if (p[0] == "quit") break;
                try
                {
                    if (p[0] == "move" && p.Length >= 3)
                    {
                        double x = double.Parse(p[1], CultureInfo.InvariantCulture);
                        double y = double.Parse(p[2], CultureInfo.InvariantCulture);
                        dot.BeginInvoke((Action)(() => { try { dot.MoveTo(x, y); } catch (Exception ex) { Log("erreur: " + ex.Message); } }));
                    }
                    else if (p[0] == "hide") dot.BeginInvoke((Action)(() => dot.Hide()));
                }
                catch (Exception ex) { Log("erreur lecture: " + ex.Message); }
            }
            dot.BeginInvoke((Action)(() => Application.Exit()));
        });
        reader.IsBackground = true;
        reader.Start();
        Application.Run();
    }
}
