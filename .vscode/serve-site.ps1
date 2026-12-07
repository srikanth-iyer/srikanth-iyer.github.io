# Starts Jekyll's preview server on a port that belongs to the current branch.
# Each branch name always turns into the same port (between 4000 and 4999),
# so every branch has its own address. If that port is busy, the next free one is used.
# The "Serve site" task in tasks.json runs this file from the site's folder.

# Put Ruby's folder on the PATH for this terminal only, so "bundle" can be found
$env:Path = 'C:\Ruby33-x64\bin;' + $env:Path

# Ask Git which branch this folder has checked out, e.g. "claude/site-plain-v1"
$branch = git rev-parse --abbrev-ref HEAD

# Turn the branch name into bytes, because the hash below works on bytes
$bytes = [System.Text.Encoding]::UTF8.GetBytes($branch)
# MD5 makes a "fingerprint" of the name: the same name always gives the same fingerprint
$hash = [System.Security.Cryptography.MD5]::Create().ComputeHash($bytes)
# Read the first 2 bytes of the fingerprint as a number from 0 to 65535
$number = [System.BitConverter]::ToUInt16($hash, 0)
# Squeeze that number into the range 4000-4999: this is the branch's own port
$port = 4000 + ($number % 1000)

# Remember where we started, so we can stop after trying 100 ports
$firstPort = $port
$lastPort = $firstPort + 99

# Try ports one by one until one is free
while ($port -le $lastPort) {
    # A listener is a small test server; we only use it to see if the port is free
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
    try {
        # Starting it works only if nothing else is using this port
        $listener.Start()
        # It worked, so the port is free: close the test listener right away
        $listener.Stop()
        # Leave the loop and keep this port
        break
    }
    catch {
        # Starting failed, so the port is taken: say so and try the next one
        Write-Host "Port $port is taken, trying $($port + 1)"
        $port++
    }
}

# If all 100 ports were taken, stop with an error
if ($port -gt $lastPort) {
    Write-Host "No free port between $firstPort and $lastPort"
    exit 1
}

# Say which branch and port we picked, so you know the address
Write-Host "Branch $branch -> http://127.0.0.1:$port"

# Start Jekyll's preview server on that port; --open-url opens it in your browser
bundle exec jekyll serve --open-url --port $port
