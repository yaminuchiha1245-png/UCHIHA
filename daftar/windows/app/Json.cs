using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Web.Script.Serialization;

namespace Uchiha.Daftar
{
    static class Json
    {
        static JavaScriptSerializer New() { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 200 }; }

        /* Null when the text is not an object. */
        public static Dictionary<string, object> Read(string text)
        {
            if (string.IsNullOrEmpty(text)) return null;
            try { return New().DeserializeObject(text) as Dictionary<string, object>; } catch (ArgumentException) { return null; } catch (InvalidOperationException) { return null; }
        }

        public static string Write(object value) { return New().Serialize(value); }
        public static string Quote(string text) { return New().Serialize(text ?? ""); }

        public static string Text(this Dictionary<string, object> o, string key)
        {
            object v;
            return o != null && o.TryGetValue(key, out v) && v != null ? Convert.ToString(v, CultureInfo.InvariantCulture) : "";
        }

        public static double Number(this Dictionary<string, object> o, string key)
        {
            double n;
            return double.TryParse(o.Text(key), NumberStyles.Any, CultureInfo.InvariantCulture, out n) ? n : 0;
        }

        public static bool True(this Dictionary<string, object> o, string key)
        {
            object v;
            return o != null && o.TryGetValue(key, out v) && v is bool && (bool)v;
        }

        public static Dictionary<string, object> Child(this Dictionary<string, object> o, string key)
        {
            object v;
            return o != null && o.TryGetValue(key, out v) ? v as Dictionary<string, object> : null;
        }

        public static IList List(this Dictionary<string, object> o, string key)
        {
            object v;
            return o != null && o.TryGetValue(key, out v) ? v as IList : null;
        }

        public static Dictionary<string, object> Of(params object[] pairs)
        {
            var o = new Dictionary<string, object>();
            for (int i = 0; i + 1 < pairs.Length; i += 2) o[(string)pairs[i]] = pairs[i + 1];
            return o;
        }

        public static string Failed(string why) { return Write(Of("ok", false, "error", why ?? "")); }
    }
}
