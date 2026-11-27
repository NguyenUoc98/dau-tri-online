#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d "dist" ]; then
  echo "Đang build giao diện lần đầu..."
  npm run build
fi
echo "Đang khởi động TikTok Live Kahoot!..."
(sleep 2 && open "http://localhost:3000/admin") >/dev/null 2>&1 &
npm start
