using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Printing;
using System.IO;

namespace Uchiha.Daftar
{
    /* The customer's slip on a receipt printer, or on any other that Windows knows. */
    static class Printer
    {
        public static string List()
        {
            var all = new List<object>();
            foreach (string name in PrinterSettings.InstalledPrinters) all.Add(name);
            string now = new PrinterSettings().PrinterName;
            return Json.Write(Json.Of("list", all, "now", all.Contains(now) ? now : ""));
        }

        /* The picture is made for the paper dot by dot (203 to the inch), so it is not stretched unless it would not fit.
           Answers null, or why it was not printed. */
        public static string Print(byte[] png, string name, int paper)
        {
            using (var picture = new Bitmap(new MemoryStream(png)))
            using (var job = new PrintDocument())
            {
                if (!string.IsNullOrEmpty(name)) job.PrinterSettings.PrinterName = name;
                if (!job.PrinterSettings.IsValid) return string.IsNullOrEmpty(name) ? "لا توجد طابعة معرّفة على هذا الجهاز." : "الطابعة «" + name + "» غير موجودة. اخترها من جديد من الإعدادات.";
                string file = App.Env("DAFTAR_PRINT_FILE");
                if (file != null) { job.PrinterSettings.PrintToFile = true; job.PrinterSettings.PrintFileName = file; }
                job.DocumentName = App.Title;
                job.PrintController = new StandardPrintController();
                job.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                job.OriginAtMargins = false;
                /* Sizes are in hundredths of an inch. */
                float wide = picture.Width / 203f * 100, tall = picture.Height / 203f * 100;
                /* On a roll the page is as long as the slip, so nothing is cut off and no paper is wasted. */
                bool roll = job.DefaultPageSettings.PaperSize.Width < 400;
                if (roll) job.DefaultPageSettings.PaperSize = new PaperSize("Slip", (int)Math.Round(paper / 25.4 * 100), Math.Max(200, (int)Math.Ceiling(tall) + 30));
                float done = 0;
                job.PrintPage += (s, e) =>
                {
                    RectangleF room = e.Graphics.VisibleClipBounds;
                    float fit = Math.Min(1, room.Width / wide), here = Math.Min(tall * fit - done, room.Height), left = roll ? Math.Max(0, (room.Width - wide * fit) / 2) : Math.Max(0, room.Width - wide * fit);
                    e.Graphics.InterpolationMode = InterpolationMode.NearestNeighbor;
                    e.Graphics.PixelOffsetMode = PixelOffsetMode.Half;
                    float k = picture.Height / (tall * fit);
                    e.Graphics.DrawImage(picture, new RectangleF(left, 0, wide * fit, here), new RectangleF(0, done * k, picture.Width, here * k), GraphicsUnit.Pixel);
                    done += here;
                    e.HasMorePages = tall * fit - done > 1;
                };
                try { job.Print(); return null; }
                catch (InvalidPrinterException e) { App.Log(e); return "تعذر الوصول إلى الطابعة."; }
                catch (Win32Exception e) { App.Log(e); return "لم تستجب الطابعة. تأكد من تشغيلها ومن وجود الورق."; }
            }
        }
    }
}
