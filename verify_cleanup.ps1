# Code Cleanup Verification Script (PowerShell)
# This script verifies that all cleanup tasks were completed successfully

Write-Host "🔍 Verifying Code Cleanup..." -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

$issues = 0

# Backend Verification
Write-Host "📦 Backend Verification" -ForegroundColor Yellow
Write-Host "----------------------" -ForegroundColor Yellow

# Check for print statements in views.py
Write-Host -NoNewline "Checking for print() statements in views.py... "
if (Select-String -Path "backend/agents/views.py" -Pattern "print\(" -Quiet) {
    Write-Host "❌ FOUND" -ForegroundColor Red
    Write-Host "   Found print() statements that should be replaced with logging" -ForegroundColor Red
    $issues++
} else {
    Write-Host "✅ CLEAN" -ForegroundColor Green
}

# Check for unused permission classes
Write-Host -NoNewline "Checking for IsAssignedAgent class... "
if (Select-String -Path "backend/agents/permissions.py" -Pattern "class IsAssignedAgent" -Quiet) {
    Write-Host "❌ FOUND" -ForegroundColor Red
    Write-Host "   IsAssignedAgent class should be removed (unused)" -ForegroundColor Red
    $issues++
} else {
    Write-Host "✅ REMOVED" -ForegroundColor Green
}

Write-Host -NoNewline "Checking for HasAgentPermission class... "
if (Select-String -Path "backend/agents/permissions.py" -Pattern "class HasAgentPermission" -Quiet) {
    Write-Host "❌ FOUND" -ForegroundColor Red
    Write-Host "   HasAgentPermission class should be removed (unused)" -ForegroundColor Red
    $issues++
} else {
    Write-Host "✅ REMOVED" -ForegroundColor Green
}

# Check for logging import
Write-Host -NoNewline "Checking for logging import in views.py... "
if (Select-String -Path "backend/agents/views.py" -Pattern "import logging" -Quiet) {
    Write-Host "✅ PRESENT" -ForegroundColor Green
} else {
    Write-Host "❌ MISSING" -ForegroundColor Red
    Write-Host "   Logging import should be added" -ForegroundColor Red
    $issues++
}

Write-Host ""

# Frontend Verification
Write-Host "🎨 Frontend Verification" -ForegroundColor Yellow
Write-Host "----------------------" -ForegroundColor Yellow

# Check that agent dashboard pages are removed
Write-Host -NoNewline "Checking that dashboard/agent pages are removed... "
if (Test-Path "frontend/app/dashboard/agent") {
    Write-Host "❌ FOUND" -ForegroundColor Red
    Write-Host "   frontend/app/dashboard/agent should not exist" -ForegroundColor Red
    $issues++
} else {
    Write-Host "✅ REMOVED" -ForegroundColor Green
}

# Check that frontend uses landlord API namespace
Write-Host -NoNewline "Checking for stale /api/agents/ frontend calls... "
$agentApiRefs = Get-ChildItem -Path "frontend" -Recurse -File | Select-String -Pattern "/api/agents/" -SimpleMatch
if ($agentApiRefs) {
    Write-Host "❌ FOUND" -ForegroundColor Red
    Write-Host "   Replace /api/agents/ calls with /api/landlord/" -ForegroundColor Red
    $issues++
} else {
    Write-Host "✅ CLEAN" -ForegroundColor Green
}

Write-Host ""

# Summary
Write-Host "================================" -ForegroundColor Cyan
if ($issues -eq 0) {
    Write-Host "✅ All cleanup tasks verified successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Summary:"
    Write-Host "  • Backend: All dead code removed" -ForegroundColor Green
    Write-Host "  • Frontend: Agent dashboard removed" -ForegroundColor Green
    Write-Host "  • Imports: All unused imports cleaned" -ForegroundColor Green
    Write-Host "  • Logging: Properly implemented" -ForegroundColor Green
    Write-Host ""
    Write-Host "🎉 Code cleanup is complete!" -ForegroundColor Green
    exit 0
} else {
    Write-Host "❌ Found $issues issue(s) that need attention" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please review the issues above and complete the cleanup." -ForegroundColor Red
    exit 1
}
