package main

import (
 "bufio"
 "fmt"
 "os"
 "os/exec"
 "path/filepath"
)

func main() {
 if err := launch(); err != nil {
  fmt.Fprintln(os.Stderr, "\nCould not run Internet Host:", err)
  fmt.Println("Press Enter to close.")
  _, _ = bufio.NewReader(os.Stdin).ReadString('\n')
  os.Exit(1)
 }
}
func launch() error {
 executable, err := os.Executable()
 if err != nil { return err }
 root := filepath.Dir(filepath.Dir(executable))
 command := exec.Command(filepath.Join(root,"runtime","node.exe"), "worker/local-host.mjs","--internet","--open-browser")
 command.Dir=root
 command.Stdin, command.Stdout, command.Stderr=os.Stdin,os.Stdout,os.Stderr
 return command.Run()
}
