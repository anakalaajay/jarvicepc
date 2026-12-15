# Jarvis PC Windows 11 Startup Helper
# Update $JarvisUrl to your published Jarvis PC URL if hosted online.
# Place a shortcut or this script in: "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup"
$JarvisUrl = "http://localhost:3000"
Start-Process $JarvisUrl
