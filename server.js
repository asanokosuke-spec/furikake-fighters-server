const http = require("http");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 10000);
const rooms = new Map();

const httpServer = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end("ふりかけファイターズ オンラインサーバー稼働中！");
});
const wss = new WebSocketServer({ server: httpServer });

function send(socket, data) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}
function makeRoomCode() {
  let code;
  do { code = String(Math.floor(100000 + Math.random() * 900000)); }
  while (rooms.has(code));
  return code;
}

wss.on("connection", (socket) => {
  let roomCode = "";
  let role = "";
  let guestTaste = 1;

  socket.on("message", (raw) => {
    let message;
    try { message = JSON.parse(raw.toString()); }
    catch { send(socket, { type: "error", message: "メッセージを読み取れないよ" }); return; }

    if (message.type === "create") {
      if (roomCode) return;
      roomCode = makeRoomCode();
      role = "host";
      rooms.set(roomCode, { host: socket, guest: null, guestTaste: 1 });
      send(socket, { type: "created", code: roomCode });
      return;
    }

    if (message.type === "join") {
      if (roomCode) return;
      const code = String(message.code || "");
      const room = rooms.get(code);
      if (!room) { send(socket, { type: "error", message: "そのコードの部屋はないよ" }); return; }
      if (room.guest) { send(socket, { type: "error", message: "その部屋は満員だよ" }); return; }
      roomCode = code;
      role = "guest";
      guestTaste = Math.max(0, Math.min(9, Number(message.taste) || 0));
      room.guestTaste = guestTaste;
      room.guest = socket;
      send(socket, { type: "joined", code: roomCode });
      send(room.host, { type: "peer_joined", code: roomCode, taste: guestTaste });
      send(room.guest, { type: "peer_joined", code: roomCode, taste: guestTaste });
      return;
    }

    // 参加後は、入力とホスト側のゲーム状態だけを相手へ中継する。
    if (roomCode && (message.type === "input" || message.type === "state")) {
      const room = rooms.get(roomCode);
      if (!room) return;
      if (message.type === "input" && role === "guest") {
        const keyName = String(message.key_name || "");
        const allowed = ["left", "right", "up", "i", "o", "p", "u"];
        if (!allowed.includes(keyName)) return;
        send(room.host, { type: "input", key_name: keyName, pressed: Boolean(message.pressed) });
      } else if (message.type === "state" && role === "host") {
        send(room.guest, message);
      }
    }
  });

  socket.on("close", () => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    if (role === "host") {
      send(room.guest, { type: "peer_left" });
      rooms.delete(roomCode);
    } else if (role === "guest") {
      room.guest = null;
      send(room.host, { type: "peer_left" });
    }
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`ふりかけファイターズ サーバー起動！ port=${PORT}`);
});
httpServer.on("error", (error) => console.error("サーバーエラー:", error.message));
