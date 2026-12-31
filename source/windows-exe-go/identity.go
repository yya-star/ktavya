package main

// Who this build is. The values here are the regular installation's; a build of
// another edition sets them from source/identity.json (-ldflags -X), so two
// editions can be installed side by side without sharing data, window or port.
var (
	appName     = "רושם"
	appTagline  = "כתיבה שעושה רושם"
	appHome     = "Ktavya"
	appInstance = "Ktavya.Standalone.Wails3"
	appWndClass = "KtavyaStandaloneWails3"
	appPort     = "47860"
)

// appTitle is the window title before a document sets its own.
func appTitle() string {
	if appTagline == "" {
		return appName
	}
	return appName + " – " + appTagline
}

func appPortNumber() int {
	n := 0
	for _, c := range appPort {
		if c < '0' || c > '9' {
			return 47860
		}
		n = n*10 + int(c-'0')
	}
	return n
}
