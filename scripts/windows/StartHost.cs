using System;
using System.Diagnostics;
using System.IO;

static class StartHost {
    static int Main(string[] args) {
        bool quiet = Array.IndexOf(args, "--no-browser") >= 0;
        try {
            string here = AppDomain.CurrentDomain.BaseDirectory;
            string root = Directory.GetParent(here.TrimEnd(Path.DirectorySeparatorChar)).FullName;
            string node = Path.Combine(root, "runtime", "node.exe");
            if (!File.Exists(node) || !File.Exists(Path.Combine(root, "worker", "local-host.mjs")))
                throw new IOException("Extract the full New Age Nights ZIP before starting the host.");
            string launch = (File.Exists(Path.Combine(root,"host.env")) ? "--env-file=host.env " : "") +
                "worker/local-host.mjs --lan" + (quiet ? "" : " --open-browser");
            Console.Title = "New Age Nights - Multiplayer Host";
            Console.WriteLine("Keep this window open while playing. Invite only through a trusted private network.");
            using (Process child = Process.Start(new ProcessStartInfo(node, launch) {
                WorkingDirectory = root, UseShellExecute = false
            })) {
                child.WaitForExit();
                if (child.ExitCode == 0 || quiet) return child.ExitCode;
            }
            Console.WriteLine("Host stopped. If it was already running, return to the browser tab.");
        } catch (Exception e) { Console.Error.WriteLine(e.Message); }
        if (!quiet && !Console.IsInputRedirected) { Console.Write("Press Enter to close."); Console.ReadLine(); }
        return 1;
    }
}
