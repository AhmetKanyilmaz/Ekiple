Import-Module (Join-Path $PSScriptRoot '..\modules\Ekiple.Install.psm1') -Force

Describe 'Resumable installation checkpoints' {
    It 'records a completed step and does not run it again' {
        $state = Join-Path $TestDrive 'resume.json'
        $script:stepCount = 0
        Invoke-EkipleCheckpoint -StatePath $state -Step 'secrets' -Action { $script:stepCount++ }
        Invoke-EkipleCheckpoint -StatePath $state -Step 'secrets' -Action { $script:stepCount++ }
        $script:stepCount | Should Be 1
        (([IO.File]::ReadAllText($state) | ConvertFrom-Json).completed -contains 'secrets') | Should Be $true
    }

    It 'does not record a failed step and allows it to be retried' {
        $state = Join-Path $TestDrive 'retry.json'
        { Invoke-EkipleCheckpoint -StatePath $state -Step 'database' -Action { throw 'failure' } } | Should Throw
        [IO.File]::Exists($state) | Should Be $false
        Invoke-EkipleCheckpoint -StatePath $state -Step 'database' -Action { }
        (([IO.File]::ReadAllText($state) | ConvertFrom-Json).completed -contains 'database') | Should Be $true
    }

    It 'refuses corrupt or unrecognized state rather than running commands' {
        $state = Join-Path $TestDrive 'corrupt.json'
        [IO.File]::WriteAllText($state, '{"version":1,"completed":["unknown"]}')
        $script:stepCount = 0
        { Invoke-EkipleCheckpoint -StatePath $state -Step 'database' -Action { $script:stepCount++ } } | Should Throw
        $script:stepCount | Should Be 0
    }

    It 'retains earlier checkpoints when a subsequent step succeeds' {
        $state = Join-Path $TestDrive 'multiple.json'
        Invoke-EkipleCheckpoint -StatePath $state -Step 'secrets' -Action { }
        Invoke-EkipleCheckpoint -StatePath $state -Step 'database' -Action { }
        $completed = @(([IO.File]::ReadAllText($state) | ConvertFrom-Json).completed)
        $completed.Count | Should Be 2
        ($completed -contains 'secrets') | Should Be $true
        ($completed -contains 'database') | Should Be $true
    }
}

Describe 'Windows installation requirements' {
    It 'accepts Windows desktop x64 with minimum memory and disk space' {
        { Assert-EkipleHostRequirements -ProductType 1 -Version '10.0.19045' -Architecture 'AMD64' -MemoryBytes 4GB -FreeBytes 40GB } | Should Not Throw
    }

    It 'rejects unsupported operating systems and low resources' {
        { Assert-EkipleHostRequirements -ProductType 3 -Version '10.0.20348' -Architecture 'AMD64' -MemoryBytes 8GB -FreeBytes 80GB } | Should Throw
        { Assert-EkipleHostRequirements -ProductType 1 -Version '6.3.9600' -Architecture 'AMD64' -MemoryBytes 8GB -FreeBytes 80GB } | Should Throw
        { Assert-EkipleHostRequirements -ProductType 1 -Version '10.0.22631' -Architecture 'ARM64' -MemoryBytes 8GB -FreeBytes 80GB } | Should Throw
        { Assert-EkipleHostRequirements -ProductType 1 -Version '10.0.22631' -Architecture 'AMD64' -MemoryBytes (4GB - 1) -FreeBytes 80GB } | Should Throw
        { Assert-EkipleHostRequirements -ProductType 1 -Version '10.0.22631' -Architecture 'AMD64' -MemoryBytes 8GB -FreeBytes (40GB - 1) } | Should Throw
    }
}

Describe 'Single installer lock' {
    It 'prevents two installation processes running concurrently' {
        $lockPath = Join-Path $TestDrive 'installer.lock'
        $script:innerRan = $false
        Invoke-EkipleInstallLock -Path $lockPath -Action {
            { Invoke-EkipleInstallLock -Path $lockPath -Action { $script:innerRan = $true } } | Should Throw
        }
        $script:innerRan | Should Be $false
    }

    It 'releases the lock when a step fails' {
        $lockPath = Join-Path $TestDrive 'retry.lock'
        { Invoke-EkipleInstallLock -Path $lockPath -Action { throw 'failed' } } | Should Throw
        $script:retryRan = $false
        Invoke-EkipleInstallLock -Path $lockPath -Action { $script:retryRan = $true }
        $script:retryRan | Should Be $true
    }
}

Describe 'Windows host discovery' {
    It 'collects Windows version, native CPU architecture, memory and target disk free space' {
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_OperatingSystem' } -MockWith { [pscustomobject]@{ ProductType = 1; Version = '10.0.22631' } }
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_ComputerSystem' } -MockWith { [pscustomobject]@{ TotalPhysicalMemory = 8589934592 } }
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_Processor' } -MockWith { [pscustomobject]@{ Architecture = 9 } }
        $facts = Get-EkipleHostFacts -DataDirectory ([IO.Path]::GetTempPath())
        $facts.ProductType | Should Be 1
        $facts.Version | Should Be '10.0.22631'
        $facts.Architecture | Should Be 'AMD64'
        $facts.MemoryBytes | Should Be 8589934592
        ($facts.FreeBytes -ge 0) | Should Be $true
    }

    It 'does not treat ARM64 processors as x64' {
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_OperatingSystem' } -MockWith { [pscustomobject]@{ ProductType = 1; Version = '10.0.22631' } }
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_ComputerSystem' } -MockWith { [pscustomobject]@{ TotalPhysicalMemory = 8589934592 } }
        Mock Get-CimInstance -ModuleName Ekiple.Install -ParameterFilter { $ClassName -eq 'Win32_Processor' } -MockWith { [pscustomobject]@{ Architecture = 12 } }
        $facts = Get-EkipleHostFacts -DataDirectory ([IO.Path]::GetTempPath())
        { Assert-EkipleHostRequirements @facts } | Should Throw
    }
}

Describe 'Protected installation directory' {
    It 'creates an isolated directory and reuses it without broad inherited permissions' {
        $path = Join-Path $TestDrive 'protected-install'
        New-EkipleInstallDirectory -Path $path
        [IO.Directory]::Exists($path) | Should Be $true
        (Get-Acl -LiteralPath $path).AreAccessRulesProtected | Should Be $true
        { New-EkipleInstallDirectory -Path $path } | Should Not Throw
    }

    It 'refuses an existing unprotected directory without changing its permissions' {
        $path = Join-Path $TestDrive 'unprotected-install'
        [IO.Directory]::CreateDirectory($path) | Out-Null
        $before = (Get-Acl -LiteralPath $path).Sddl
        { New-EkipleInstallDirectory -Path $path } | Should Throw
        (Get-Acl -LiteralPath $path).Sddl | Should Be $before
    }

    It 'refuses an existing protected directory that grants access to everyone' {
        $path = Join-Path $TestDrive 'exposed-install'
        New-EkipleInstallDirectory -Path $path
        $acl = Get-Acl -LiteralPath $path
        $everyone = New-Object Security.Principal.SecurityIdentifier('S-1-1-0')
        $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($everyone, 'Read', 'Allow')))
        [IO.Directory]::SetAccessControl($path, $acl)
        { New-EkipleInstallDirectory -Path $path } | Should Throw
    }
}

Describe 'Installation plan execution' {
    It 'executes steps in order and resumes from the failed step' {
        $state = Join-Path $TestDrive 'plan.json'
        $lock = Join-Path $TestDrive 'plan.lock'
        $script:ran = @()
        $actions = [ordered]@{
            prerequisites = { $script:ran += 'prerequisites' }
            configuration = { $script:ran += 'configuration'; throw 'interrupted' }
            secrets = { $script:ran += 'secrets' }
        }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath $lock -Actions $actions } | Should Throw
        ($script:ran -join ',') | Should Be 'prerequisites,configuration'
        $actions.configuration = { $script:ran += 'configuration-retry' }
        Invoke-EkipleInstallPlan -StatePath $state -LockPath $lock -Actions $actions
        ($script:ran -join ',') | Should Be 'prerequisites,configuration,configuration-retry,secrets'
    }

    It 'rejects duplicate or out-of-order steps before any action runs' {
        $script:ran = $false
        $actions = [ordered]@{ secrets = { $script:ran = $true }; prerequisites = { $script:ran = $true } }
        { Invoke-EkipleInstallPlan -StatePath (Join-Path $TestDrive 'bad.json') -LockPath (Join-Path $TestDrive 'bad.lock') -Actions $actions } | Should Throw
        $script:ran | Should Be $false
    }

    It 'refuses a state file that skips required earlier steps' {
        $state = Join-Path $TestDrive 'skipped.json'
        [IO.File]::WriteAllText($state, '{"version":1,"completed":["secrets"]}')
        $script:ran = $false
        $actions = [ordered]@{ prerequisites = { $script:ran = $true }; configuration = { }; secrets = { } }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath (Join-Path $TestDrive 'skipped.lock') -Actions $actions } | Should Throw
        $script:ran | Should Be $false
    }

    It 'refuses to resume when a completed step has lost a required file' {
        $state = Join-Path $TestDrive 'missing-artifact.json'
        $config = Join-Path $TestDrive 'missing-installation.env'
        [IO.File]::WriteAllText($state, '{"version":1,"completed":["prerequisites","configuration"]}')
        $script:ran = $false
        $actions = [ordered]@{ prerequisites = { $script:ran = $true }; configuration = { $script:ran = $true }; secrets = { $script:ran = $true } }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath (Join-Path $TestDrive 'missing.lock') -Actions $actions -RequiredFiles @{ configuration = $config } } | Should Throw
        $script:ran | Should Be $false
        [IO.File]::Exists($config) | Should Be $false
    }

    It 'does not record a step as complete when its required file was not created' {
        $state = Join-Path $TestDrive 'no-artifact.json'
        $config = Join-Path $TestDrive 'not-created.env'
        $actions = [ordered]@{ prerequisites = { }; configuration = { }; secrets = { } }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath (Join-Path $TestDrive 'no-artifact.lock') -Actions $actions -RequiredFiles @{ configuration = $config } } | Should Throw
        $completed = @(([IO.File]::ReadAllText($state) | ConvertFrom-Json).completed)
        ($completed -contains 'configuration') | Should Be $false
    }

    It 'resumes without recreating a required file that is still present' {
        $state = Join-Path $TestDrive 'present-artifact.json'
        $config = Join-Path $TestDrive 'present.env'
        $script:configPath = $config
        $script:count = 0
        $actions = [ordered]@{
            prerequisites = { }
            configuration = { $script:count++; [IO.File]::WriteAllText($script:configPath, 'original') }
        }
        $lock = Join-Path $TestDrive 'present.lock'
        Invoke-EkipleInstallPlan -StatePath $state -LockPath $lock -Actions $actions -RequiredFiles @{ configuration = $config }
        Invoke-EkipleInstallPlan -StatePath $state -LockPath $lock -Actions $actions -RequiredFiles @{ configuration = $config }
        $script:count | Should Be 1
        [IO.File]::ReadAllText($config) | Should Be 'original'
    }

    It 'validates completed files before running any later steps' {
        $state = Join-Path $TestDrive 'tampered-artifact.json'
        $config = Join-Path $TestDrive 'tampered.env'
        [IO.File]::WriteAllText($state, '{"version":1,"completed":["prerequisites","configuration"]}')
        [IO.File]::WriteAllText($config, 'changed')
        $script:ran = $false
        $actions = [ordered]@{ prerequisites = { }; configuration = { }; secrets = { $script:ran = $true } }
        $validators = @{ configuration = { throw 'configuration changed' } }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath (Join-Path $TestDrive 'tampered.lock') -Actions $actions -RequiredFiles @{ configuration = $config } -FileValidators $validators } | Should Throw 'configuration changed'
        $script:ran | Should Be $false
    }

    It 'can validate an earlier plan prefix after later steps have completed' {
        $state = Join-Path $TestDrive 'longer-state.json'
        [IO.File]::WriteAllText($state, '{"version":1,"completed":["prerequisites","configuration","secrets","images"]}')
        $script:ran = $false
        $actions = [ordered]@{ prerequisites = { $script:ran = $true }; configuration = { $script:ran = $true }; secrets = { $script:ran = $true } }
        { Invoke-EkipleInstallPlan -StatePath $state -LockPath (Join-Path $TestDrive 'longer.lock') -Actions $actions } | Should Not Throw
        $script:ran | Should Be $false
    }
}

Describe 'Container runtime readiness' {
    It 'accepts an available WSL and Linux Docker engine with Compose' {
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith {
            param($Executable, $Arguments)
            if ($Executable -eq 'wsl.exe') { return [pscustomobject]@{ ExitCode = 0; Output = '' } }
            if ($Arguments -eq 'info --format "{{.OSType}}"') { return [pscustomobject]@{ ExitCode = 0; Output = 'linux' } }
            return [pscustomobject]@{ ExitCode = 0; Output = '2.30.0' }
        }
        { Assert-EkipleContainerRuntime } | Should Not Throw
    }

    It 'stops if WSL, Compose or the Linux engine is unavailable' {
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith { [pscustomobject]@{ ExitCode = 1; Output = '' } }
        { Assert-EkipleContainerRuntime } | Should Throw
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith {
            param($Executable, $Arguments)
            if ($Executable -eq 'wsl.exe') { return [pscustomobject]@{ ExitCode = 0; Output = '' } }
            if ($Arguments -eq 'info --format "{{.OSType}}"') { return [pscustomobject]@{ ExitCode = 0; Output = 'windows' } }
            return [pscustomobject]@{ ExitCode = 0; Output = '2.30.0' }
        }
        { Assert-EkipleContainerRuntime } | Should Throw
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith {
            param($Executable, $Arguments)
            if ($Executable -eq 'wsl.exe') { return [pscustomobject]@{ ExitCode = 0; Output = '' } }
            if ($Arguments -eq 'info --format "{{.OSType}}"') { return [pscustomobject]@{ ExitCode = 0; Output = 'linux' } }
            return [pscustomobject]@{ ExitCode = 1; Output = '' }
        }
        { Assert-EkipleContainerRuntime } | Should Throw
    }

    It 'accepts later Compose major versions that support v2 syntax' {
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith {
            param($Executable, $Arguments)
            if ($Executable -eq 'wsl.exe') { return [pscustomobject]@{ ExitCode = 0; Output = '' } }
            if ($Arguments -eq 'info --format "{{.OSType}}"') { return [pscustomobject]@{ ExitCode = 0; Output = 'linux' } }
            return [pscustomobject]@{ ExitCode = 0; Output = '5.5.1' }
        }
        { Assert-EkipleContainerRuntime } | Should Not Throw
    }

    It 'rejects Compose versions too old for the appliance configuration' {
        Mock Invoke-EkipleRuntimeProbe -ModuleName Ekiple.Install -MockWith {
            param($Executable, $Arguments)
            if ($Executable -eq 'wsl.exe') { return [pscustomobject]@{ ExitCode = 0; Output = '' } }
            if ($Arguments -eq 'info --format "{{.OSType}}"') { return [pscustomobject]@{ ExitCode = 0; Output = 'linux' } }
            return [pscustomobject]@{ ExitCode = 0; Output = '2.23.0' }
        }
        { Assert-EkipleContainerRuntime } | Should Throw
    }
}

Describe 'Local installation configuration' {
    It 'generates private LAN addresses and retains the pinned image and installation identity' {
        $id = [guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00'
        $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image $image -InstallationId $id -InstallationName 'Test Kafe' -Version '1.2.3'
        $config.APP_URL | Should Be 'http://192.168.1.9:3000'
        $config.SUPABASE_PUBLIC_URL | Should Be 'http://192.168.1.9:8000'
        $config.EKIPLE_IMAGE | Should Be $image
        $config.INSTALLATION_ID | Should Be $id.ToString()
        $config.EKIPLE_DATA_DIR | Should Be ([IO.Path]::GetFullPath($TestDrive))
        $config.Keys -contains 'JWT_SECRET' | Should Be $false
    }

    It 'rejects public addresses, tag-only images, port collisions and unsafe names' {
        $base = @{ DataDirectory = $TestDrive; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        $case = $base.Clone(); $case.HostAddress = '8.8.8.8'; { New-EkipleLanConfig @case } | Should Throw
        $case = $base.Clone(); $case.HostAddress = '127.0.0.1'; { New-EkipleLanConfig @case } | Should Throw
        $case = $base.Clone(); $case.Image = 'ghcr.io/example/ekiple:latest'; { New-EkipleLanConfig @case } | Should Throw
        $case = $base.Clone(); $case.WebPort = 3000; $case.ApiPort = 3000; { New-EkipleLanConfig @case } | Should Throw
        $case = $base.Clone(); $case.InstallationName = "bad`nname"; { New-EkipleLanConfig @case } | Should Throw
    }
}

Describe 'Installation preflight' {
    It 'checks host resources before attempting the container runtime' {
        Mock Get-EkipleHostFacts -ModuleName Ekiple.Install -MockWith { @{ ProductType = 1; Version = '10.0.22631'; Architecture = 'AMD64'; MemoryBytes = 2GB; FreeBytes = 80GB } }
        Mock Assert-EkipleContainerRuntime -ModuleName Ekiple.Install -MockWith { throw 'runtime check should not run' }
        try { Invoke-EkipleBasicPreflight -DataDirectory $TestDrive; throw 'preflight unexpectedly succeeded' }
        catch { $_.Exception.Message | Should Match 'memory' }
    }

    It 'stops when the container runtime is unavailable' {
        Mock Get-EkipleHostFacts -ModuleName Ekiple.Install -MockWith { @{ ProductType = 1; Version = '10.0.22631'; Architecture = 'AMD64'; MemoryBytes = 8GB; FreeBytes = 80GB } }
        Mock Assert-EkipleSsd -ModuleName Ekiple.Install -MockWith { }
        Mock Assert-EkipleContainerRuntime -ModuleName Ekiple.Install -MockWith { throw 'runtime unavailable' }
        { Invoke-EkipleBasicPreflight -DataDirectory $TestDrive } | Should Throw
    }
}

Describe 'Installation data disk type' {
    It 'accepts SSD-backed disks and refuses HDD or unknown media' {
        Mock Get-EkiplePhysicalMediaType -ModuleName Ekiple.Install -MockWith { 'SSD' }
        { Assert-EkipleSsd -DataDirectory $TestDrive } | Should Not Throw
        Mock Get-EkiplePhysicalMediaType -ModuleName Ekiple.Install -MockWith { 'HDD' }
        { Assert-EkipleSsd -DataDirectory $TestDrive } | Should Throw
        Mock Get-EkiplePhysicalMediaType -ModuleName Ekiple.Install -MockWith { 'Unspecified' }
        { Assert-EkipleSsd -DataDirectory $TestDrive } | Should Throw
        Mock Get-EkiplePhysicalMediaType -ModuleName Ekiple.Install -MockWith { 'SSD'; 'HDD' }
        { Assert-EkipleSsd -DataDirectory $TestDrive } | Should Throw
        Mock Get-EkiplePhysicalMediaType -ModuleName Ekiple.Install -MockWith { }
        { Assert-EkipleSsd -DataDirectory $TestDrive } | Should Throw
    }
}

Describe 'Installation configuration persistence' {
    It 'writes configuration once and accepts an identical resume without overwriting' {
        $path = Join-Path $TestDrive 'installation.env'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00') -InstallationName 'Test Kafe' -Version '1.2.3'
        Write-EkipleLanConfig -Path $path -Config $config
        $first = [IO.File]::ReadAllText($path)
        Write-EkipleLanConfig -Path $path -Config $config
        [IO.File]::ReadAllText($path) | Should Be $first
        $config.INSTALLATION_NAME = 'Other Kafe'
        { Write-EkipleLanConfig -Path $path -Config $config } | Should Throw
        [IO.File]::ReadAllText($path) | Should Be $first
    }

    It 'rejects unexpected keys and newline injection without creating a file' {
        $path = Join-Path $TestDrive 'bad-config.env'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3'
        $config['EXTRA_SECRET'] = 'bad'
        { Write-EkipleLanConfig -Path $path -Config $config } | Should Throw
        [IO.File]::Exists($path) | Should Be $false
        $config.Remove('EXTRA_SECRET')
        $config.INSTALLATION_NAME = "bad`nEVIL=yes"
        { Write-EkipleLanConfig -Path $path -Config $config } | Should Throw
        [IO.File]::Exists($path) | Should Be $false
    }

    It 'rejects a configuration whose public address disagrees with the validated LAN host' {
        $path = Join-Path $TestDrive 'inconsistent.env'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3'
        $config.APP_URL = 'http://8.8.8.8:3000'
        { Write-EkipleLanConfig -Path $path -Config $config } | Should Throw
        [IO.File]::Exists($path) | Should Be $false
    }

    It 'never creates a missing file in validation-only mode' {
        $path = Join-Path $TestDrive 'missing-validate.env'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3'
        try { Write-EkipleLanConfig -Path $path -Config $config -ValidateExisting; throw 'validation unexpectedly succeeded' }
        catch { $_.Exception.Message | Should Match 'missing' }
        [IO.File]::Exists($path) | Should Be $false
    }

    It 'round-trips apostrophes and dollar signs through Docker Compose without interpolation' -Skip:($null -eq (Get-Command docker -ErrorAction SilentlyContinue)) {
        $path = Join-Path $TestDrive 'quoted.env'
        $composePath = Join-Path $TestDrive 'compose-test.yaml'
        $name = 'Ahmet''s $Cafe'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName $name -Version '1.2.3'
        Write-EkipleLanConfig -Path $path -Config $config
        [IO.File]::WriteAllText($composePath, 'services:' + "`n" + '  test:' + "`n" + '    image: alpine:3' + "`n" + '    environment:' + "`n" + '      TEST_NAME: ${INSTALLATION_NAME}' + "`n")
        $json = docker compose --env-file $path -f $composePath config --format json 2>$null | Out-String
        if ($LASTEXITCODE -ne 0) { throw 'Docker Compose could not parse the generated configuration.' }
        # Compose's normalized JSON escapes a literal dollar as $$ for re-interpolation.
        ($json | ConvertFrom-Json).services.test.environment.TEST_NAME | Should Be 'Ahmet''s $$Cafe'
    }

    It 'loads the existing LAN configuration exactly, including special characters' {
        $path = Join-Path $TestDrive 'read-existing.env'
        $name = 'Ahmet''s $Cafe'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00') -InstallationName $name -Version '1.2.3'
        Write-EkipleLanConfig -Path $path -Config $config
        $read = Read-EkipleLanConfig -Path $path
        $read.INSTALLATION_NAME | Should Be $name
        $read.INSTALLATION_ID | Should Be 'eb1e7878-9625-4c36-ae48-c1d33c899e00'
        $read.APP_URL | Should Be 'http://192.168.1.9:3000'
    }

    It 'rejects extra, duplicate or altered settings rather than executing their contents' {
        $path = Join-Path $TestDrive 'tampered-config.env'
        $config = New-EkipleLanConfig -DataDirectory $TestDrive -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3'
        Write-EkipleLanConfig -Path $path -Config $config
        [IO.File]::AppendAllText($path, "EXTRA='unsafe'`n")
        { Read-EkipleLanConfig -Path $path } | Should Throw
    }
}

Describe 'Initialize local installation files' {
    It 'creates and validates local configuration and secrets without replacing them on resume' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        $install = Join-Path $TestDrive 'local-install'
        $data = Join-Path $TestDrive 'local-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null
        [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00'; InstallationName = 'Test Kafe'; Version = '1.2.3' }
        Initialize-EkipleLanFiles @parameters
        $config = Join-Path $install 'installation.env'
        $secret = Join-Path $install 'secrets.env'
        [IO.File]::Exists($config) | Should Be $true
        [IO.File]::Exists($secret) | Should Be $true
        $first = [Convert]::ToBase64String([IO.File]::ReadAllBytes($secret))
        Initialize-EkipleLanFiles @parameters
        [Convert]::ToBase64String([IO.File]::ReadAllBytes($secret)) | Should Be $first
        $changed = $parameters.Clone(); $changed.InstallationName = 'Other Kafe'
        { Initialize-EkipleLanFiles @changed } | Should Throw
        [Convert]::ToBase64String([IO.File]::ReadAllBytes($secret)) | Should Be $first
        [IO.File]::Delete($secret)
        { Initialize-EkipleLanFiles @parameters } | Should Throw
        [IO.File]::Exists($secret) | Should Be $false
    }

    It 'creates no installation files when prerequisites fail' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { throw 'preflight failed' }
        $install = Join-Path $TestDrive 'failed-install'
        $data = Join-Path $TestDrive 'failed-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null
        [IO.Directory]::CreateDirectory($data) | Out-Null
        { Initialize-EkipleLanFiles -InstallDirectory $install -DataDirectory $data -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3' } | Should Throw 'preflight failed'
        @(Get-ChildItem -LiteralPath $install -Force).Count | Should Be 0
    }

    It 'refuses a nonempty data directory when there is no prior installation state' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        $install = Join-Path $TestDrive 'existing-install'
        $data = Join-Path $TestDrive 'existing-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null
        [IO.Directory]::CreateDirectory($data) | Out-Null
        $marker = Join-Path $data 'existing.txt'
        [IO.File]::WriteAllText($marker, 'keep existing data')
        { Initialize-EkipleLanFiles -InstallDirectory $install -DataDirectory $data -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3' } | Should Throw 'not empty'
        [IO.File]::ReadAllText($marker) | Should Be 'keep existing data'
        @(Get-ChildItem -LiteralPath $install -Force).Count | Should Be 0
    }

    It 'rejects an installation directory inside the data directory' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        $data = Join-Path $TestDrive 'overlap-data'
        $install = Join-Path $data 'install'
        [IO.Directory]::CreateDirectory($install) | Out-Null
        { Initialize-EkipleLanFiles -InstallDirectory $install -DataDirectory $data -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3' } | Should Throw 'overlap'
    }
}

Describe 'Installation data ownership' {
    It 'claims an empty data directory and resumes with the same identity after data appears' {
        $data = Join-Path $TestDrive 'claim-data'
        $marker = Join-Path $TestDrive 'claim.json'
        [IO.Directory]::CreateDirectory($data) | Out-Null
        $id = [guid]::NewGuid()
        Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId $id
        [IO.File]::Exists($marker) | Should Be $true
        [IO.File]::WriteAllText((Join-Path $data 'database-file'), 'existing')
        { Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId $id } | Should Not Throw
    }

    It 'refuses unclaimed nonempty data and never changes its contents' {
        $data = Join-Path $TestDrive 'unclaimed-data'
        $marker = Join-Path $TestDrive 'unclaimed.json'
        [IO.Directory]::CreateDirectory($data) | Out-Null
        [IO.File]::WriteAllText((Join-Path $data 'existing'), 'keep')
        { Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId ([guid]::NewGuid()) } | Should Throw
        [IO.File]::Exists($marker) | Should Be $false
        [IO.File]::ReadAllText((Join-Path $data 'existing')) | Should Be 'keep'
    }

    It 'refuses a marker from another installation or a marker inside the data directory' {
        $data = Join-Path $TestDrive 'wrong-owner-data'
        $marker = Join-Path $TestDrive 'wrong-owner.json'
        [IO.Directory]::CreateDirectory($data) | Out-Null
        Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId ([guid]::NewGuid())
        { Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath $marker -InstallationId ([guid]::NewGuid()) } | Should Throw
        { Confirm-EkipleDataOwnership -DataDirectory $data -MarkerPath (Join-Path $data 'marker.json') -InstallationId ([guid]::NewGuid()) } | Should Throw
    }
}

Describe 'Compose appliance commands' {
    It 'starts database plus Auth and Storage schema prerequisites, without web services' {
        $compose = Join-Path $TestDrive 'compose file.yaml'
        $template = Join-Path $TestDrive 'defaults file.env'
        $config = Join-Path $TestDrive 'install file.env'
        $secret = Join-Path $TestDrive 'secret file.env'
        $args = @(Get-EkipleComposeArguments -Project 'ekipleabc123' -ComposePath $compose -TemplatePath $template -ConfigPath $config -SecretPath $secret -Operation 'start-db')
        ($args -contains $compose) | Should Be $true
        ($args -contains $template) | Should Be $true
        ($args -contains $config) | Should Be $true
        ($args -contains $secret) | Should Be $true
        ($args[-3..-1] -join ',') | Should Be 'db,auth,storage'
        ($args -contains '--wait') | Should Be $true
        ($args -contains 'web') | Should Be $false
        ($args -contains 'down') | Should Be $false
    }

    It 'rejects unsafe project names before running Docker' {
        { Get-EkipleComposeArguments -Project 'bad;project' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'pull' } | Should Throw
    }

    It 'validates Compose configuration without starting services' {
        $args = @(Get-EkipleComposeArguments -Project 'ekipleabc123' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'validate')
        ($args[-2]) | Should Be 'config'
        ($args[-1]) | Should Be '--quiet'
        ($args -contains 'up') | Should Be $false
    }

    It 'starts application services only after the database preparation stage' {
        $args = @(Get-EkipleComposeArguments -Project 'ekipleabc123' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'start-app')
        ($args -contains 'web') | Should Be $true
        ($args -contains 'worker') | Should Be $true
        ($args -contains '--wait') | Should Be $true
        ($args -contains 'down') | Should Be $false
    }

    It 'queries all Compose services for structured health status' {
        $args = @(Get-EkipleComposeArguments -Project 'ekipleabc123' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'status')
        ($args[-4..-1] -join ',') | Should Be 'ps,--all,--format,json'
    }

    It 'stops data-writing services for backup without stopping the database' {
        $args = @(Get-EkipleComposeArguments -Project 'ekipleabc123' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'stop-writers')
        ($args -contains 'stop') | Should Be $true
        ($args -contains 'web') | Should Be $true
        ($args -contains 'storage') | Should Be $true
        ($args -contains 'db') | Should Be $false
        ($args -contains 'down') | Should Be $false
    }

    It 'reports Docker failure without exposing command output' {
        Mock Invoke-EkipleDockerCommand -ModuleName Ekiple.Install -MockWith { [pscustomobject]@{ ExitCode = 1; Output = 'secret-value' } }
        try { Invoke-EkipleCompose -Project 'ekipleabc123' -ComposePath 'C:\a.yml' -TemplatePath 'C:\t.env' -ConfigPath 'C:\c.env' -SecretPath 'C:\s.env' -Operation 'pull'; throw 'unexpected success' }
        catch { $_.Exception.Message | Should Match 'failed'; $_.Exception.Message | Should Not Match 'secret-value' }
    }
}

Describe 'Compose command integration' {
    It 'accepts successful commands that emit warnings and handles paths with spaces' -Skip:($null -eq (Get-Command docker -ErrorAction SilentlyContinue)) {
        $directory = Join-Path $TestDrive 'compose path with spaces'
        [IO.Directory]::CreateDirectory($directory) | Out-Null
        $compose = Join-Path $directory 'compose.yaml'
        $template = Join-Path $directory 'defaults.env'
        $config = Join-Path $directory 'installation.env'
        $secret = Join-Path $directory 'secrets.env'
        [IO.File]::WriteAllText($compose, 'services:' + "`n" + '  db:' + "`n" + '    image: alpine:3' + "`n" + '    environment:' + "`n" + '      TEST_UNSET: ${EKIPLE_TEST_UNSET_OPTIONAL}' + "`n")
        foreach ($file in @($template, $config, $secret)) { [IO.File]::WriteAllText($file, '# test only') }
        $previous = $global:ErrorActionPreference
        try {
            $global:ErrorActionPreference = 'Stop'
            Invoke-EkipleCompose -Project 'ekipletest' -ComposePath $compose -TemplatePath $template -ConfigPath $config -SecretPath $secret -Operation 'validate'
        }
        finally { $global:ErrorActionPreference = $previous }
    }
}

Describe 'Isolated local database preparation' {
    It 'validates settings, starts only the claimed database and runs migrations on resume' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Invoke-EkipleCompose -ModuleName Ekiple.Install -MockWith {
            param($Project, $ComposePath, $TemplatePath, $ConfigPath, $SecretPath, $Operation)
            $global:EkipleTestDbActions += $Operation
            if ($Operation -eq 'database-id') { return ('a' * 64) }
        }
        Mock Invoke-EkipleMigrations -ModuleName Ekiple.Install -MockWith { $global:EkipleTestDbActions += 'migrate' }
        $install = Join-Path $TestDrive 'db-prep-install'; $data = Join-Path $TestDrive 'db-prep-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null; [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        $global:EkipleTestDbActions = @()
        Start-EkipleLanDatabase @parameters
        ($global:EkipleTestDbActions -join ',') | Should Be 'validate,pull,start-db,database-id,migrate'
        [IO.File]::Exists((Join-Path $install 'data-ownership.json')) | Should Be $true
        $global:EkipleTestDbActions = @()
        Start-EkipleLanDatabase @parameters
        ($global:EkipleTestDbActions -join ',') | Should Be 'validate,pull,start-db,database-id,migrate'
    }

    It 'does not invoke Docker for unclaimed data created after initial setup' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Invoke-EkipleCompose -ModuleName Ekiple.Install -MockWith { throw 'Docker must not run' }
        $install = Join-Path $TestDrive 'unclaimed-install'; $data = Join-Path $TestDrive 'unclaimed-after-init'
        [IO.Directory]::CreateDirectory($install) | Out-Null; [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        Initialize-EkipleLanFiles @parameters
        [IO.File]::WriteAllText((Join-Path $data 'existing-file'), 'do not touch')
        { Start-EkipleLanDatabase @parameters } | Should Throw 'not empty'
        [IO.File]::ReadAllText((Join-Path $data 'existing-file')) | Should Be 'do not touch'
    }
}

Describe 'First owner setup orchestration' {
    It 'reuses the protected setup token and never includes it in the state file' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanDatabase -ModuleName Ekiple.Install -MockWith { }
        Mock Invoke-EkipleCompose -ModuleName Ekiple.Install -MockWith {
            param($Project, $ComposePath, $TemplatePath, $ConfigPath, $SecretPath, $Operation)
            if ($Operation -eq 'database-id') { return ('a' * 64) }
            if ($Operation -eq 'status') { return '{}' }
        }
        $global:EkipleBootstrapMockStatus = 'new'
        Mock Get-EkipleBootstrapDatabaseStatus -ModuleName Ekiple.Install -MockWith { $global:EkipleBootstrapMockStatus }
        Mock Invoke-EkipleBootstrapIssue -ModuleName Ekiple.Install -MockWith { $global:EkipleBootstrapMockStatus = 'pending' }
        $global:EkipleHealthWasChecked = $false
        Mock Assert-EkipleComposeHealth -ModuleName Ekiple.Install -MockWith { $global:EkipleHealthWasChecked = $true }
        $install = Join-Path $TestDrive 'setup-install'; $data = Join-Path $TestDrive 'setup-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null; [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        Initialize-EkipleLanFiles @parameters
        $first = Start-EkipleLanBootstrap @parameters
        $second = Start-EkipleLanBootstrap @parameters
        $first | Should Be $second
        $global:EkipleHealthWasChecked | Should Be $true
        ($first -cmatch '^http://192\.168\.1\.9:3000/setup/[A-Za-z0-9_-]{43}$') | Should Be $true
        $token = $first.Substring($first.LastIndexOf('/') + 1)
        [IO.File]::ReadAllText((Join-Path $install 'install-state.json')).Contains($token) | Should Be $false
    }

    It 'does not create a replacement token when an existing active token file is missing' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanDatabase -ModuleName Ekiple.Install -MockWith { }
        Mock Invoke-EkipleCompose -ModuleName Ekiple.Install -MockWith { param($Project, $ComposePath, $TemplatePath, $ConfigPath, $SecretPath, $Operation) if ($Operation -eq 'database-id') { return ('a' * 64) }; if ($Operation -eq 'status') { return '{}' } }
        Mock Get-EkipleBootstrapDatabaseStatus -ModuleName Ekiple.Install -MockWith { 'pending' }
        $install = Join-Path $TestDrive 'missing-token-install'; $data = Join-Path $TestDrive 'missing-token-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null; [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        Initialize-EkipleLanFiles @parameters
        { Start-EkipleLanBootstrap @parameters } | Should Throw 'missing'
        [IO.File]::Exists((Join-Path $install 'bootstrap.json')) | Should Be $false
    }

    It 'starts the application without issuing a new token after setup is complete' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanDatabase -ModuleName Ekiple.Install -MockWith { }
        Mock Invoke-EkipleCompose -ModuleName Ekiple.Install -MockWith { param($Project, $ComposePath, $TemplatePath, $ConfigPath, $SecretPath, $Operation) if ($Operation -eq 'database-id') { return ('a' * 64) }; if ($Operation -eq 'status') { return '{}' } }
        Mock Get-EkipleBootstrapDatabaseStatus -ModuleName Ekiple.Install -MockWith { 'complete' }
        Mock Assert-EkipleComposeHealth -ModuleName Ekiple.Install -MockWith { }
        $install = Join-Path $TestDrive 'complete-install'; $data = Join-Path $TestDrive 'complete-data'
        [IO.Directory]::CreateDirectory($install) | Out-Null; [IO.Directory]::CreateDirectory($data) | Out-Null
        $parameters = @{ InstallDirectory = $install; DataDirectory = $data; HostAddress = '192.168.1.9'; Image = ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)); InstallationId = [guid]::NewGuid(); InstallationName = 'Test Kafe'; Version = '1.2.3' }
        Initialize-EkipleLanFiles @parameters
        @(Start-EkipleLanBootstrap @parameters).Count | Should Be 0
        [IO.File]::Exists((Join-Path $install 'bootstrap.json')) | Should Be $false
    }
}

Describe 'Local installer entry point' {
    It 'checks prerequisites before creating an installation directory' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { throw 'prerequisite failed' }
        $install = Join-Path $TestDrive 'entry-failed'
        { Invoke-EkipleLocalInstaller -InstallDirectory $install -HostAddress '192.168.1.9' -InstallationName 'Test Kafe' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -Version '1.2.3' } | Should Throw 'prerequisite failed'
        [IO.Directory]::Exists($install) | Should Be $false
    }

    It 'creates a protected installation directory and starts a fresh LAN setup' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanBootstrap -ModuleName Ekiple.Install -MockWith { $global:EkipleEntryStarted = $true }
        $global:EkipleEntryStarted = $false
        $install = Join-Path $TestDrive 'entry-new'
        Invoke-EkipleLocalInstaller -InstallDirectory $install -HostAddress '192.168.1.9' -InstallationName 'Test Kafe' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -Version '1.2.3'
        $global:EkipleEntryStarted | Should Be $true
        (Get-Acl -LiteralPath $install).AreAccessRulesProtected | Should Be $true
        [IO.Directory]::Exists((Join-Path $install 'data')) | Should Be $true
    }

    It 'refuses to recreate a missing data directory for an existing installation' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        $install = Join-Path $TestDrive 'entry-missing-data'
        New-EkipleInstallDirectory -Path $install
        $config = New-EkipleLanConfig -DataDirectory (Join-Path $install 'data') -HostAddress '192.168.1.9' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -InstallationId ([guid]::NewGuid()) -InstallationName 'Test Kafe' -Version '1.2.3'
        Write-EkipleLanConfig -Path (Join-Path $install 'installation.env') -Config $config
        [IO.File]::WriteAllText((Join-Path $install 'install-state.json'), '{"version":1,"completed":["prerequisites"]}')
        { Invoke-EkipleLocalInstaller -InstallDirectory $install -HostAddress '192.168.1.9' -InstallationName 'Test Kafe' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -Version '1.2.3' } | Should Throw 'data directory'
        [IO.Directory]::Exists((Join-Path $install 'data')) | Should Be $false
    }

    It 'reuses the saved installation identity and rejects an unapproved image change' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanBootstrap -ModuleName Ekiple.Install -MockWith {
            param($InstallDirectory, $DataDirectory, $HostAddress, $Image, $InstallationId, $InstallationName, $Version, $WebPort, $ApiPort)
            $global:EkipleEntryIdentity = $InstallationId
        }
        $install = Join-Path $TestDrive 'entry-resume'; New-EkipleInstallDirectory -Path $install
        $data = Join-Path $install 'data'; [IO.Directory]::CreateDirectory($data) | Out-Null
        $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
        $id = [guid]'eb1e7878-9625-4c36-ae48-c1d33c899e00'
        $config = New-EkipleLanConfig -DataDirectory $data -HostAddress '192.168.1.9' -Image $image -InstallationId $id -InstallationName 'Test Kafe' -Version '1.2.3'
        Write-EkipleLanConfig -Path (Join-Path $install 'installation.env') -Config $config
        $global:EkipleEntryIdentity = $null
        Invoke-EkipleLocalInstaller -InstallDirectory $install -Image $image -Version '1.2.3'
        $global:EkipleEntryIdentity | Should Be $id
        { Invoke-EkipleLocalInstaller -InstallDirectory $install -Image ('ghcr.io/example/ekiple@sha256:' + ('b' * 64)) -Version '1.2.3' } | Should Throw 'different release'
    }

    It 'opens the login page on the configured default port after setup is complete' {
        Mock Invoke-EkipleBasicPreflight -ModuleName Ekiple.Install -MockWith { }
        Mock Start-EkipleLanBootstrap -ModuleName Ekiple.Install -MockWith { }
        Mock Start-Process -ModuleName Ekiple.Install -MockWith { param($FilePath) $global:EkipleOpenedUrl = $FilePath }
        $global:EkipleOpenedUrl = $null
        Invoke-EkipleLocalInstaller -InstallDirectory (Join-Path $TestDrive 'entry-browser') -HostAddress '192.168.1.9' -InstallationName 'Test Kafe' -Image ('ghcr.io/example/ekiple@sha256:' + ('a' * 64)) -Version '1.2.3' -LaunchBrowser
        $global:EkipleOpenedUrl | Should Be 'http://192.168.1.9:3000/login'
    }
}

Describe 'Release metadata validation' {
    It 'accepts a semantic version and immutable GHCR application image' {
        $path = Join-Path $TestDrive 'release-valid.json'
        $image = 'ghcr.io/example/ekiple@sha256:' + ('a' * 64)
        @{ version = '1.2.3'; applicationImage = $image; images = @{} } | ConvertTo-Json -Compress | Set-Content -LiteralPath $path -Encoding UTF8
        $info = Get-EkipleReleaseInfo -Path $path
        $info.Version | Should Be '1.2.3'
        $info.Image | Should Be $image
    }

    It 'rejects missing or mutable image references and invalid versions' {
        $path = Join-Path $TestDrive 'release-invalid.json'
        [IO.File]::WriteAllText($path, '{"version":"1.2.3","applicationImage":"ghcr.io/example/ekiple:latest"}')
        { Get-EkipleReleaseInfo -Path $path } | Should Throw
        [IO.File]::WriteAllText($path, '{"version":"latest","applicationImage":"invalid"}')
        { Get-EkipleReleaseInfo -Path $path } | Should Throw
    }
}

Describe 'Safe user-facing installer errors' {
    It 'explains known prerequisite failures without exposing internal details' {
        $message = Get-EkipleSafeErrorMessage -Message 'Docker Desktop is unavailable or not running.'
        $message | Should Match 'Docker Desktop'
        $message | Should Match 'calis'
    }

    It 'does not copy unknown error content or a setup token into the message' {
        $sensitive = 'unexpected error https://example/setup/super-secret-token'
        $message = Get-EkipleSafeErrorMessage -Message $sensitive
        $message.Contains('super-secret-token') | Should Be $false
        $message.Contains('example') | Should Be $false
    }
}
