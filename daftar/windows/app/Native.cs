using System;
using System.Runtime.InteropServices;

namespace Uchiha.Daftar
{
    /* The few things asked of Windows directly. */
    static class Native
    {
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int RegisterWindowMessage(string name);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, int message, IntPtr a, IntPtr b);
        [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern int SetCurrentProcessExplicitAppUserModelID(string id);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid folder, uint flags, IntPtr user, out IntPtr path);
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);

        public static readonly int ShowMe = RegisterWindowMessage("UCHIHA.ShowMe." + App.Id);

        public static void CallFirst()
        {
            AllowSetForegroundWindow(-1);
            PostMessage((IntPtr)0xffff, ShowMe, IntPtr.Zero, IntPtr.Zero);
        }

        /* A title bar in the colour of the shop, with white words on it. Windows 10 knows only the dark one, and older versions keep their own. */
        public static void Title(IntPtr window, System.Drawing.Color colour)
        {
            try
            {
                int on = 1, ground = colour.R | colour.G << 8 | colour.B << 16;
                if (DwmSetWindowAttribute(window, 20, ref on, 4) != 0) DwmSetWindowAttribute(window, 19, ref on, 4);
                DwmSetWindowAttribute(window, 35, ref ground, 4);
            }
            catch (Exception) { /* Windows 7 */ }
        }

        public static string Downloads()
        {
            IntPtr path;
            if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out path) != 0) return null;
            try { return Marshal.PtrToStringUni(path); } finally { Marshal.FreeCoTaskMem(path); }
        }
    }
}
