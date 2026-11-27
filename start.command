#!/bin/bash
cd "$(dirname "$0")"
echo "Đang khởi động TikTok Live Kahoot!..."
open "http://localhost:3000/admin" >/dev/null 2>&1 &
npm start
