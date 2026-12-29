package main

import (
	"github.com/tc-hib/winres"
	"os"
)

func check(err error) {
	if err != nil {
		panic(err)
	}
}
func main() {
	f, err := os.Open("../../ktavya.ico")
	check(err)
	defer f.Close()
	icon, err := winres.LoadICO(f)
	check(err)
	var r winres.ResourceSet
	check(r.SetIcon(winres.ID(1), icon))
	r.SetManifest(winres.AppManifest{DPIAwareness: winres.DPIPerMonitorV2})
	out, err := os.Create("../../rsrc_windows_amd64.syso")
	check(err)
	check(r.WriteObject(out, winres.ArchAMD64))
	check(out.Close())
}
