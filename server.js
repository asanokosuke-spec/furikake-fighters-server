
const { WebSocketServer, WebSocket } = require("ws");

const server = new WebSocketServer({ port: 8080 });
const rooms = new Map();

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

server.on("connection", (socket) => {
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

      rooms.set(roomCode, {
        host: socket,
        guest: null
      });

      send(socket, {
        type: "created",
        code: roomCode
      });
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

      // 参加者本人にも joined を通知する
      send(socket, {
        type: "joined",
        code: roomCode
      });

      // ホスト・参加者の両方へ、対戦相手が揃ったことを通知する
      send(room.host, {
        type: "peer_joined",
        code: roomCode
      });
      send(room.guest, {
        type: "peer_joined",
        code: roomCode
      });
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
});

server.on("listening", () => {
  console.log("ふりかけファイターズのサーバー起動！");
  console.log("ポート: 8080");
});

server.on("error", (error) => {
  console.error("サーバーエラー:", error.message);
});
