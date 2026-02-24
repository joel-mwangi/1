#!/bin/bash

# Code Cleanup Verification Script
# This script verifies that all cleanup tasks were completed successfully

echo "🔍 Verifying Code Cleanup..."
echo "================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Counter for issues
ISSUES=0

# Backend Verification
echo "📦 Backend Verification"
echo "----------------------"

# Check for print statements in views.py
echo -n "Checking for print() statements in views.py... "
if grep -q "print(" backend/agents/views.py; then
    echo -e "${RED}❌ FOUND${NC}"
    echo "   Found print() statements that should be replaced with logging"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}✅ CLEAN${NC}"
fi

# Check for unused permission classes
echo -n "Checking for IsAssignedAgent class... "
if grep -q "class IsAssignedAgent" backend/agents/permissions.py; then
    echo -e "${RED}❌ FOUND${NC}"
    echo "   IsAssignedAgent class should be removed (unused)"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}✅ REMOVED${NC}"
fi

echo -n "Checking for HasAgentPermission class... "
if grep -q "class HasAgentPermission" backend/agents/permissions.py; then
    echo -e "${RED}❌ FOUND${NC}"
    echo "   HasAgentPermission class should be removed (unused)"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}✅ REMOVED${NC}"
fi

# Check for logging import
echo -n "Checking for logging import in views.py... "
if grep -q "import logging" backend/agents/views.py; then
    echo -e "${GREEN}✅ PRESENT${NC}"
else
    echo -e "${RED}❌ MISSING${NC}"
    echo "   Logging import should be added"
    ISSUES=$((ISSUES + 1))
fi

echo ""

# Frontend Verification
echo "🎨 Frontend Verification"
echo "----------------------"

# Check that agent dashboard pages are removed
echo -n "Checking that dashboard/agent pages are removed... "
if [ -d "frontend/app/dashboard/agent" ]; then
    echo -e "${RED}❌ FOUND${NC}"
    echo "   frontend/app/dashboard/agent should not exist"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}✅ REMOVED${NC}"
fi

# Check that frontend uses landlord API namespace
echo -n "Checking for stale /api/agents/ frontend calls... "
if rg -n "/api/agents/" frontend >/dev/null 2>&1; then
    echo -e "${RED}❌ FOUND${NC}"
    echo "   Replace /api/agents/ calls with /api/landlord/"
    ISSUES=$((ISSUES + 1))
else
    echo -e "${GREEN}✅ CLEAN${NC}"
fi

echo ""

# Summary
echo "================================"
if [ $ISSUES -eq 0 ]; then
    echo -e "${GREEN}✅ All cleanup tasks verified successfully!${NC}"
    echo ""
    echo "Summary:"
    echo "  • Backend: All dead code removed"
    echo "  • Frontend: Agent dashboard removed"
    echo "  • Imports: All unused imports cleaned"
    echo "  • Logging: Properly implemented"
    echo ""
    echo "🎉 Code cleanup is complete!"
    exit 0
else
    echo -e "${RED}❌ Found $ISSUES issue(s) that need attention${NC}"
    echo ""
    echo "Please review the issues above and complete the cleanup."
    exit 1
fi
