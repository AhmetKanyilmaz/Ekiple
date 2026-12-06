Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Health.psm1') -Force

Describe 'Appliance service readiness' {
    It 'accepts exactly one running healthy instance of every required service' {
        $names = @('db', 'auth', 'rest', 'storage', 'realtime', 'api-gw', 'web', 'worker', 'imgproxy')
        $lines = @($names | ForEach-Object { @{ Service = $_; State = 'running'; Health = 'healthy' } | ConvertTo-Json -Compress }) -join "`n"
        { Assert-EkipleComposeHealth -JsonLines $lines } | Should Not Throw
        $arrayJson = '[' + (($lines -split "`n") -join ',') + ']'
        { Assert-EkipleComposeHealth -JsonLines $arrayJson } | Should Not Throw
    }

    It 'rejects missing, stopped, unhealthy or duplicated required services' {
        $names = @('db', 'auth', 'rest', 'storage', 'realtime', 'api-gw', 'web', 'worker', 'imgproxy')
        $objects = @($names | ForEach-Object { @{ Service = $_; State = 'running'; Health = 'healthy' } })
        $missing = @($objects | Where-Object { $_.Service -ne 'storage' } | ForEach-Object { $_ | ConvertTo-Json -Compress }) -join "`n"
        { Assert-EkipleComposeHealth -JsonLines $missing } | Should Throw
        $objects[0].Health = 'unhealthy'
        $unhealthy = @($objects | ForEach-Object { $_ | ConvertTo-Json -Compress }) -join "`n"
        { Assert-EkipleComposeHealth -JsonLines $unhealthy } | Should Throw
        $objects[0].Health = 'healthy'; $objects[1].State = 'exited'
        $stopped = @($objects | ForEach-Object { $_ | ConvertTo-Json -Compress }) -join "`n"
        { Assert-EkipleComposeHealth -JsonLines $stopped } | Should Throw
        $objects[1].State = 'running'
        $duplicate = @($objects + $objects[0] | ForEach-Object { $_ | ConvertTo-Json -Compress }) -join "`n"
        { Assert-EkipleComposeHealth -JsonLines $duplicate } | Should Throw
    }

    It 'rejects malformed health output rather than assuming success' {
        { Assert-EkipleComposeHealth -JsonLines 'not-json' } | Should Throw
    }
}
