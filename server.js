const http = require("http");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = process.env.PORT || 10000;
const rooms = new Map();

const httpServer = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Furikake Fighters server is running!");
});

const wss = new WebSocketServer({ server: httpServer });

function send(socket, data) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(data));
  }
}

function makeRoomCode() {
  let code;
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
  } while (rooms.has(code));
  return code;
}

wss.on("connection", (socket) => {
  let roomCode = "";
  let role = "";

  socket.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      send(socket, { type: "error", message: "メッセージを読み取れないよ" });
      return;
    }

    if (message.type === "create") {
      if (roomCode !== "") return;
      roomCode = makeRoomCode();
      role = "host";
      rooms.set(roomCode, { host: socket, guest: null });
      send(socket, { type: "created", code: roomCode });
      return;
    }

    if (message.type === "join") {
      if (roomCode !== "") return;
      const code = String(message.code || "");
      const room = rooms.get(code);

      if (!room) {
        send(socket, { type: "error", message: "そのコードの部屋はないよ" });
        return;
      }
      if (room.guest !== null) {
        send(socket, { type: "error", message: "その部屋は満員だよ" });
        return;
      }

      roomCode = code;
      role = "guest";
      room.guest = socket;

      send(socket, { type: "joined", code: roomCode });
      send(room.host, { type: "peer_joined", code: roomCode });
      send(room.guest, { type: "peer_joined", code: roomCode });
    }
  });

  socket.on("close", () => {
    if (roomCode === "") return;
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

  socket.on("error", (error) => {
    console.error("WebSocketエラー:", error.message);
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`ふりかけファイターズのサーバー起動！ port=${PORT}`);
});

httpServer.on("error", (error) => {
  console.error("HTTPサーバーエラー:", error.message);
});
