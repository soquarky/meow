import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Game state
  const players: Record<string, { 
    id: string, 
    x: number, 
    y: number, 
    color: string, 
    health: number,
    armor: number,
    energy: number,
    weapon: string,
    kills: number,
    rotation: number
  }> = {};

  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    // Initialize player
    players[socket.id] = {
      id: socket.id,
      x: 2000 + Math.random() * 6000,
      y: 2000 + Math.random() * 6000,
      color: `hsl(${Math.random() * 360}, 70%, 50%)`,
      health: 100,
      armor: 100,
      energy: 100,
      weapon: 'assault',
      kills: 0,
      rotation: 0,
    };

    // Send current players to the new connection
    socket.emit("currentPlayers", players);

    // Broadcast new player to others
    socket.broadcast.emit("newPlayer", players[socket.id]);

    socket.on("playerMovement", (movementData) => {
      if (players[socket.id]) {
        players[socket.id].x = movementData.x;
        players[socket.id].y = movementData.y;
        socket.broadcast.emit("playerMoved", players[socket.id]);
      }
    });

    socket.on("attack", (data?: { pressure?: number }) => {
      const attacker = players[socket.id];
      if (!attacker || attacker.health <= 0) return;

      const pressure = data?.pressure || 1.0;
      const damage = 10 * pressure;

      Object.values(players).forEach(target => {
        if (target.id === socket.id || target.health <= 0) return;

        const dist = Math.sqrt(Math.pow(attacker.x - target.x, 2) + Math.pow(attacker.y - target.y, 2));
        if (dist < 60) {
          target.health -= damage;
          io.emit("playerDamaged", { id: target.id, health: target.health, attackerId: socket.id });

          if (target.health <= 0) {
            target.health = 0;
            io.emit("playerKilled", { id: target.id, killerId: socket.id });
            
            // Respawn after 3 seconds
            setTimeout(() => {
              if (players[target.id]) {
                players[target.id].health = 100;
                players[target.id].x = 2000 + Math.random() * 6000;
                players[target.id].y = 2000 + Math.random() * 6000;
                io.emit("playerRespawned", players[target.id]);
              }
            }, 3000);
          }
        }
      });
    });

    socket.on("disconnect", () => {
      console.log(`User disconnected: ${socket.id}`);
      delete players[socket.id];
      io.emit("playerDisconnected", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
