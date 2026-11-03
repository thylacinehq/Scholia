#!/bin/bash
# Pulse Platform Startup Script

echo "Starting Pulse Platform..."

# Kill any existing processes on our ports
fuser -k 9900/tcp 2>/dev/null
fuser -k 9901/tcp 2>/dev/null

# Start Backend
cd "$(cd "$(dirname "$0")" && pwd)"/backend
nohup npx ts-node src/index.ts > /tmp/pulse-backend.log 2>&1 &
BACKEND_PID=$!
echo "Backend started (PID: $BACKEND_PID)"

# Wait for backend to be ready
sleep 4
if curl -s http://localhost:9900/health > /dev/null; then
  echo "✓ Backend ready at http://localhost:9900"
else
  echo "✗ Backend failed to start. Check /tmp/pulse-backend.log"
fi

# Start Frontend
cd "$(cd "$(dirname "$0")" && pwd)"/frontend
nohup npm run dev > /tmp/pulse-frontend.log 2>&1 &
FRONTEND_PID=$!
echo "Frontend started (PID: $FRONTEND_PID)"

sleep 4
if curl -s -o /dev/null -w "%{http_code}" http://localhost:9901 | grep -q "200"; then
  echo "✓ Frontend ready at http://localhost:9901"
else
  echo "✗ Frontend failed to start. Check /tmp/pulse-frontend.log"
fi

echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║  PULSE is running                            ║"
echo "║  Frontend:    http://localhost:9901          ║"
echo "║  Backend API: http://localhost:9900          ║"
echo "║  Super Admin: http://localhost:9901/super-admin/login ║"
echo "╚══════════════════════════════════════════════╝"
