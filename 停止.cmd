@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "$f=Join-Path $env:LOCALAPPDATA 'tt14-local.pid'; if(Test-Path $f){$expected=[int](Get-Content $f); $owner=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8614 -State Listen -ErrorAction SilentlyContinue; if($owner.OwningProcess -eq $expected -and (Get-Process -Id $expected).Name -eq 'node' -and (Invoke-RestMethod 'http://127.0.0.1:8614/health') -eq 'tuntun14-ready'){Stop-Process -Id $expected; Remove-Item -LiteralPath $f}}"
