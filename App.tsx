import React, { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Player, EnvironmentObject, LootItem, Particle, WeaponType } from './types';
import { LogOut, Sword, ZoomIn, ZoomOut, Map as MapIcon, Shield, Zap, Target, Crosshair, Package, Activity, Info } from 'lucide-react';

const WORLD_SIZE = 10000;
const MINIMAP_SIZE = 220;
const VIEW_DISTANCE = 1200;
const FOG_RADIUS = 600;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [myId, setMyId] = useState<string>('');
  const [isCamping, setIsCamping] = useState(false);
  const [campProgress, setCampProgress] = useState(0);
  const [zoom, setZoom] = useState(0.8);
  const [killLog, setKillLog] = useState<string[]>([]);
  const [dimensions, setDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [selectedClass, setSelectedClass] = useState<WeaponType>('assault');
  const [showClassSelect, setShowClassSelect] = useState(true);

  // Local state for smooth movement
  const myPlayerRef = useRef<Player>({ 
    id: '', 
    x: 5000, 
    y: 5000, 
    color: 'blue', 
    health: 100, 
    armor: 100, 
    energy: 100, 
    weapon: 'assault', 
    kills: 0, 
    rotation: 0 
  });
  const playersRef = useRef<Record<string, Player>>({});
  
  // Environment & Loot
  const environmentRef = useRef<EnvironmentObject[]>([]);
  const lootRef = useRef<LootItem[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const lastShotRef = useRef(0);
  const mousePosRef = useRef({ x: 0, y: 0 });
  const shakeRef = useRef(0);
  const keysPressed = useRef<Record<string, boolean>>({});
  const joystickRef = useRef<{ x: number, y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const objects: EnvironmentObject[] = [];
    // Generate Biomes
    for (let i = 0; i < 1200; i++) {
      const type = ['tree', 'rock', 'bush', 'building', 'water'][Math.floor(Math.random() * 5)] as any;
      objects.push({
        id: `env-${i}`,
        type,
        x: Math.random() * WORLD_SIZE,
        y: Math.random() * WORLD_SIZE,
        size: type === 'building' ? 180 + Math.random() * 250 : (type === 'water' ? 300 + Math.random() * 500 : 45 + Math.random() * 75),
        rotation: Math.random() * Math.PI * 2
      });
    }
    environmentRef.current = objects;

    // Generate Initial Loot
    const initialLoot: LootItem[] = [];
    for (let i = 0; i < 100; i++) {
      initialLoot.push({
        id: `loot-${i}`,
        type: ['health', 'armor', 'ammo', 'weapon'][Math.floor(Math.random() * 4)] as any,
        x: Math.random() * WORLD_SIZE,
        y: Math.random() * WORLD_SIZE,
        amount: Math.floor(Math.random() * 50) + 10
      });
    }
    lootRef.current = initialLoot;

    const handleResize = () => setDimensions({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setMyId(newSocket.id!);
      myPlayerRef.current.id = newSocket.id!;
    });

    newSocket.on('currentPlayers', (serverPlayers: Record<string, Player>) => {
      playersRef.current = serverPlayers;
      if (serverPlayers[newSocket.id!]) {
        myPlayerRef.current = { ...serverPlayers[newSocket.id!] };
      }
      setPlayers({ ...serverPlayers });
    });

    newSocket.on('newPlayer', (player: Player) => {
      playersRef.current[player.id] = player;
      setPlayers({ ...playersRef.current });
    });

    newSocket.on('playerMoved', (player: Player) => {
      if (player.id !== newSocket.id) {
        playersRef.current[player.id] = player;
      }
    });

    newSocket.on('playerDisconnected', (id: string) => {
      delete playersRef.current[id];
      setPlayers({ ...playersRef.current });
    });

    newSocket.on('playerDamaged', ({ id, health }: { id: string, health: number }) => {
      if (playersRef.current[id]) {
        const oldHealth = playersRef.current[id].health;
        playersRef.current[id].health = health;
        
        // Spawn particles on damage
        for (let i = 0; i < 10; i++) {
          particlesRef.current.push({
            id: `p-${Date.now()}-${Math.random()}`,
            x: playersRef.current[id].x,
            y: playersRef.current[id].y,
            vx: (Math.random() - 0.5) * 300,
            vy: (Math.random() - 0.5) * 300,
            life: 1.0,
            maxLife: 1.0,
            color: '#ef4444',
            size: 4,
            type: 'blood'
          });
        }

        if (id === newSocket.id) {
          myPlayerRef.current.health = health;
          if (health < oldHealth) shakeRef.current = 15; // Shake screen on damage
        }
      }
    });

    newSocket.on('playerKilled', ({ id, killerId }: { id: string, killerId: string }) => {
      const msg = `Player ${killerId.substring(0, 4)} SLAYED ${id.substring(0, 4)}`;
      setKillLog(prev => [...prev.slice(-4), msg]);
      if (playersRef.current[id]) playersRef.current[id].health = 0;
      if (id === newSocket.id) myPlayerRef.current.health = 0;
    });

    newSocket.on('playerRespawned', (player: Player) => {
      playersRef.current[player.id] = player;
      if (player.id === newSocket.id) {
        myPlayerRef.current = { ...player };
      }
      setPlayers({ ...playersRef.current });
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keysPressed.current[e.key] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keysPressed.current[e.key] = false; };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const startCamping = () => {
    setIsCamping(true);
    setCampProgress(0);
  };

  const cancelCamping = () => {
    setIsCamping(false);
    setCampProgress(0);
  };

  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = (time - lastTime) / 1000;
      lastTime = time;

      update(dt);
      draw();

      animationFrameId = requestAnimationFrame(loop);
    };

    const update = (dt: number) => {
      const speed = 350;
      let dx = 0;
      let dy = 0;

      // Update screen shake
      if (shakeRef.current > 0) shakeRef.current -= dt * 60;
      if (shakeRef.current < 0) shakeRef.current = 0;

      // Update particles
      particlesRef.current = particlesRef.current.filter(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * (p.type === 'muzzle' ? 10 : 2);
        return p.life > 0;
      });

      if (keysPressed.current['ArrowUp'] || keysPressed.current['w']) dy -= 1;
      if (keysPressed.current['ArrowDown'] || keysPressed.current['s']) dy += 1;
      if (keysPressed.current['ArrowLeft'] || keysPressed.current['a']) dx -= 1;
      if (keysPressed.current['ArrowRight'] || keysPressed.current['d']) dx += 1;

      // Add joystick input
      dx += joystickRef.current.x;
      dy += joystickRef.current.y;

      // Calculate Rotation (Look at Mouse)
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const angle = Math.atan2(mousePosRef.current.y - centerY, mousePosRef.current.x - centerX);
        myPlayerRef.current.rotation = angle;
      }

      if (dx !== 0 || dy !== 0) {
        if (isCamping) cancelCamping();

        const length = Math.sqrt(dx * dx + dy * dy);
        const moveX = (dx / length) * speed * dt;
        const moveY = (dy / length) * speed * dt;

        const nextX = myPlayerRef.current.x + moveX;
        const nextY = myPlayerRef.current.y + moveY;

        // Simple world bounds
        myPlayerRef.current.x = Math.max(0, Math.min(WORLD_SIZE, nextX));
        myPlayerRef.current.y = Math.max(0, Math.min(WORLD_SIZE, nextY));

        // Loot Collection
        lootRef.current = lootRef.current.filter(item => {
          const dist = Math.sqrt(Math.pow(myPlayerRef.current.x - item.x, 2) + Math.pow(myPlayerRef.current.y - item.y, 2));
          if (dist < 50) {
            if (item.type === 'health') myPlayerRef.current.health = Math.min(100, myPlayerRef.current.health + (item.amount || 20));
            if (item.type === 'armor') myPlayerRef.current.armor = Math.min(100, myPlayerRef.current.armor + (item.amount || 20));
            return false;
          }
          return true;
        });

        socket?.emit('playerMovement', { 
          x: myPlayerRef.current.x, 
          y: myPlayerRef.current.y,
          rotation: myPlayerRef.current.rotation 
        });
      }

      // Camping logic
      if (isCamping) {
        setCampProgress(prev => {
          const next = prev + dt;
          if (next >= 5) {
            window.location.reload();
            return 5;
          }
          return next;
        });
      }
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height } = dimensions;
      canvas.width = width;
      canvas.height = height;

      // Camera follow
      const camX = myPlayerRef.current.x - (width / 2) / zoom + (Math.random() - 0.5) * shakeRef.current;
      const camY = myPlayerRef.current.y - (height / 2) / zoom + (Math.random() - 0.5) * shakeRef.current;

      // Clear
      ctx.fillStyle = '#020617'; 
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);

      // Draw Biomes
      ctx.fillStyle = '#064e3b'; // Deep Forest
      ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);
      
      // Desert Biome (Top Right)
      ctx.fillStyle = '#451a03';
      ctx.fillRect(WORLD_SIZE * 0.6, 0, WORLD_SIZE * 0.4, WORLD_SIZE * 0.4);
      
      // Tundra Biome (Bottom Left)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, WORLD_SIZE * 0.6, WORLD_SIZE * 0.4, WORLD_SIZE * 0.4);

      // Draw Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.02)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= WORLD_SIZE; i += 500) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, WORLD_SIZE); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(WORLD_SIZE, i); ctx.stroke();
      }

      // Draw Loot
      lootRef.current.forEach(item => {
        const dist = Math.sqrt(Math.pow(item.x - myPlayerRef.current.x, 2) + Math.pow(item.y - myPlayerRef.current.y, 2));
        if (dist > VIEW_DISTANCE) return;

        ctx.save();
        ctx.translate(item.x, item.y);
        
        // Glow
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
        const color = item.type === 'health' ? '#22c55e' : (item.type === 'armor' ? '#3b82f6' : '#eab308');
        grad.addColorStop(0, color + '44');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();

        // Icon placeholder
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });

      // Draw Environment Objects (Shadows First)
      const sunDir = { x: 0.5, y: 0.5 };
      environmentRef.current.forEach(obj => {
        const dist = Math.sqrt(Math.pow(obj.x - myPlayerRef.current.x, 2) + Math.pow(obj.y - myPlayerRef.current.y, 2));
        if (dist > VIEW_DISTANCE) return;

        ctx.save();
        ctx.translate(obj.x, obj.y);
        
        // Shadow (Dynamic based on sun)
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        if (obj.type === 'tree') {
          ctx.ellipse(obj.size * 0.5 * sunDir.x, obj.size * 0.5 * sunDir.y, obj.size * 0.6, obj.size * 0.3, Math.atan2(sunDir.y, sunDir.x), 0, Math.PI * 2);
        } else if (obj.type === 'building') {
          ctx.fillRect(10, 10, obj.size, obj.size);
        } else {
          ctx.arc(5, 5, obj.size * 0.4, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      });

      // Draw Environment Objects (Actual)
      environmentRef.current.forEach(obj => {
        const dist = Math.sqrt(Math.pow(obj.x - myPlayerRef.current.x, 2) + Math.pow(obj.y - myPlayerRef.current.y, 2));
        if (dist > VIEW_DISTANCE) return;

        ctx.save();
        ctx.translate(obj.x, obj.y);
        ctx.rotate(obj.rotation);

        if (obj.type === 'tree') {
          ctx.fillStyle = '#064e3b';
          ctx.beginPath(); ctx.arc(0, 0, obj.size * 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#065f46';
          ctx.beginPath(); ctx.arc(-5, -5, obj.size * 0.3, 0, Math.PI * 2); ctx.fill();
        } else if (obj.type === 'rock') {
          ctx.fillStyle = '#334155';
          ctx.beginPath(); ctx.moveTo(-obj.size/2, 0); ctx.lineTo(0, -obj.size/2); ctx.lineTo(obj.size/2, 0); ctx.lineTo(0, obj.size/2); ctx.closePath(); ctx.fill();
        } else if (obj.type === 'building') {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, obj.size, obj.size);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 4;
          ctx.strokeRect(0, 0, obj.size, obj.size);
        } else if (obj.type === 'water') {
          ctx.fillStyle = '#0c4a6e';
          ctx.beginPath(); ctx.arc(0, 0, obj.size, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      });

      const drawPlayer = (p: Player, isMe: boolean) => {
        if (p.health <= 0) return;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation || 0);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath(); ctx.arc(8, 8, 30, 0, Math.PI * 2); ctx.fill();

        // Body
        const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, 30);
        grad.addColorStop(0, p.color);
        grad.addColorStop(1, '#000');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = isMe ? '#fbbf24' : '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Weapon
        ctx.fillStyle = '#475569';
        ctx.fillRect(20, -5, 40, 10);
        ctx.strokeStyle = '#1e293b';
        ctx.strokeRect(20, -5, 40, 10);

        // Eyes
        ctx.fillStyle = 'white';
        ctx.beginPath(); ctx.arc(10, -8, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(10, 8, 6, 0, Math.PI * 2); ctx.fill();

        ctx.restore();

        // UI Info (Non-rotated)
        ctx.save();
        ctx.translate(p.x, p.y);
        const barWidth = 80;
        // Armor
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(-barWidth / 2, -75, barWidth, 6);
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(-barWidth / 2, -75, barWidth * ((p.armor || 0) / 100), 6);
        // Health
        ctx.fillStyle = '#450a0a';
        ctx.fillRect(-barWidth / 2, -65, barWidth, 10);
        ctx.fillStyle = p.health > 30 ? '#166534' : '#991b1b';
        ctx.fillRect(-barWidth / 2, -65, barWidth * (p.health / 100), 10);

        ctx.fillStyle = 'white';
        ctx.font = 'bold 14px "JetBrains Mono"';
        ctx.textAlign = 'center';
        ctx.fillText(isMe ? 'YOU' : p.id.substring(0, 4), 0, 60);
        ctx.restore();
      };

      // Draw Other Players
      Object.values(playersRef.current).forEach((p: any) => {
        const player = p as Player;
        if (player.id === myId) return;
        const dist = Math.sqrt(Math.pow(player.x - myPlayerRef.current.x, 2) + Math.pow(player.y - myPlayerRef.current.y, 2));
        if (dist < VIEW_DISTANCE) drawPlayer(player, false);
      });

      // Draw Me
      drawPlayer(myPlayerRef.current, true);

      // Draw Particles
      particlesRef.current.forEach(p => {
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.beginPath(); 
        ctx.arc(p.x, p.y, p.size * (p.life / p.maxLife), 0, Math.PI * 2); 
        ctx.fill();
        ctx.globalAlpha = 1.0;
      });

      ctx.restore();

      // Fog of War / Line of Sight
      ctx.save();
      const fogGrad = ctx.createRadialGradient(width/2, height/2, FOG_RADIUS * 0.5, width/2, height/2, FOG_RADIUS);
      fogGrad.addColorStop(0, 'transparent');
      fogGrad.addColorStop(1, 'rgba(0,0,0,0.8)');
      ctx.fillStyle = fogGrad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Vignette
      const vignette = ctx.createRadialGradient(width/2, height/2, width/4, width/2, height/2, width/1.5);
      vignette.addColorStop(0, 'transparent');
      vignette.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      // Draw Minimap
      ctx.save();
      const mmX = width - MINIMAP_SIZE - 30;
      const mmY = 30;
      ctx.translate(mmX, mmY);
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      ctx.fillRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.strokeRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);

      const scale = MINIMAP_SIZE / WORLD_SIZE;
      Object.values(playersRef.current).forEach((p: any) => {
        if (p.id === myId || p.health <= 0) return;
        ctx.fillStyle = 'red';
        ctx.beginPath(); ctx.arc(p.x * scale, p.y * scale, 2, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(myPlayerRef.current.x * scale, myPlayerRef.current.y * scale, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [socket, myId, isCamping]);

  const handleJoystick = (dx: number, dy: number) => {
    joystickRef.current = { x: dx, y: dy };
  };

  const attack = (e?: React.PointerEvent) => {
    if (myPlayerRef.current.health > 0) {
      const pressure = e?.pressure || 1.0;
      socket?.emit('attack', { pressure });
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950 flex flex-col items-center justify-center overflow-hidden touch-none font-mono">
      <div className="relative w-full h-full overflow-hidden bg-slate-900">
        <canvas
          ref={canvasRef}
          onMouseMove={(e) => {
            mousePosRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerDown={(e) => {
            if (showClassSelect) return;
            attack(e);
            // Spawn muzzle flash
            particlesRef.current.push({
              id: `muzzle-${Date.now()}`,
              x: myPlayerRef.current.x + Math.cos(myPlayerRef.current.rotation) * 40,
              y: myPlayerRef.current.y + Math.sin(myPlayerRef.current.rotation) * 40,
              vx: 0, vy: 0, life: 1.0, maxLife: 1.0, color: '#fbbf24', size: 15, type: 'muzzle'
            });
            shakeRef.current = 5;
          }}
          className="w-full h-full cursor-crosshair"
        />
        
        {/* HUD - Top Left */}
        <div className="absolute top-8 left-8 flex flex-col gap-4 pointer-events-none">
          <div className="bg-slate-900/90 backdrop-blur-2xl border-l-4 border-emerald-500 p-6 rounded-r-2xl shadow-2xl min-w-[320px]">
            <div className="flex items-center gap-4 mb-6">
              <div className="relative">
                <div className="w-16 h-16 rounded-xl border-2 border-white/20 shadow-lg overflow-hidden" style={{ backgroundColor: myPlayerRef.current.color }}>
                  <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-black text-[10px] font-black px-2 py-0.5 rounded-md shadow-lg">LVL 42</div>
              </div>
              <div>
                <div className="text-white font-black text-2xl tracking-tighter flex items-center gap-2">
                  {myId.substring(0, 4).toUpperCase()}
                  <Activity size={16} className="text-emerald-500 animate-pulse" />
                </div>
                <div className="flex items-center gap-2 text-slate-400 text-[10px] uppercase font-bold tracking-[0.2em]">
                  <Target size={12} className="text-red-500" />
                  Sector {Math.floor(myPlayerRef.current.x / 1000)}-{Math.floor(myPlayerRef.current.y / 1000)}
                </div>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex justify-between items-end">
                  <span className="text-[9px] text-slate-500 font-black uppercase tracking-widest">Vitality</span>
                  <span className="text-sm text-white font-black">{Math.round(myPlayerRef.current.health)}/100</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-white/5">
                  <div 
                    className={`h-full transition-all duration-300 ${myPlayerRef.current.health > 30 ? 'bg-emerald-500' : 'bg-red-600'}`} 
                    style={{ width: `${myPlayerRef.current.health}%` }} 
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-end">
                  <span className="text-[9px] text-slate-500 font-black uppercase tracking-widest">Armor Integrity</span>
                  <span className="text-sm text-blue-400 font-black">{Math.round(myPlayerRef.current.armor || 0)}%</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-white/5">
                  <div 
                    className="h-full bg-blue-500 transition-all duration-300" 
                    style={{ width: `${myPlayerRef.current.armor || 0}%` }} 
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-8">
              <div className="flex-1 bg-slate-800/40 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                <Shield size={18} className="text-blue-400 mb-1" />
                <span className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Armor</span>
                <span className="text-xs text-white font-black">T3 PLATE</span>
              </div>
              <div className="flex-1 bg-slate-800/40 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                <Zap size={18} className="text-yellow-400 mb-1" />
                <span className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Energy</span>
                <span className="text-xs text-white font-black">STABLE</span>
              </div>
              <div className="flex-1 bg-slate-800/40 p-3 rounded-xl border border-white/5 flex flex-col items-center">
                <Package size={18} className="text-emerald-400 mb-1" />
                <span className="text-[8px] text-slate-500 font-bold uppercase tracking-widest">Loot</span>
                <span className="text-xs text-white font-black">4 ITEMS</span>
              </div>
            </div>
          </div>

          {/* Kill Log */}
          <div className="flex flex-col gap-2">
            {killLog.map((log, i) => (
              <div key={i} className="bg-red-600/10 text-red-400 text-[10px] font-black px-4 py-2 rounded-lg border border-red-600/20 uppercase italic animate-in fade-in slide-in-from-left-4 duration-500 flex items-center gap-2">
                <Sword size={12} />
                {log}
              </div>
            ))}
          </div>
        </div>

        {/* Minimap Label */}
        <div className="absolute top-8 right-8 flex flex-col items-end gap-3 pointer-events-none">
           <div className="bg-black/80 backdrop-blur-xl px-4 py-2 rounded-xl border border-white/10 flex items-center gap-3 shadow-2xl">
              <MapIcon size={16} className="text-blue-400" />
              <div className="flex flex-col">
                <span className="text-white font-black text-[10px] uppercase tracking-[0.2em]">Tactical Overlay</span>
                <span className="text-slate-500 text-[8px] font-bold uppercase">Grid Alpha-9</span>
              </div>
           </div>
        </div>

        {/* Zoom Controls - Bottom Center */}
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 flex items-center gap-8 bg-slate-900/90 backdrop-blur-2xl px-8 py-4 rounded-3xl border border-white/10 shadow-2xl">
          <button onClick={() => setZoom(z => Math.max(0.4, z - 0.1))} className="text-slate-500 hover:text-white transition-colors"><ZoomOut size={28} /></button>
          <div className="w-64 h-1.5 bg-slate-800 rounded-full relative">
            <div className="absolute top-1/2 -translate-y-1/2 h-5 w-5 bg-blue-500 rounded-full shadow-[0_0_20px_rgba(59,130,246,0.5)] border-2 border-white" style={{ left: `${((zoom - 0.4) / 1.6) * 100}%` }} />
          </div>
          <button onClick={() => setZoom(z => Math.min(2, z + 0.1))} className="text-slate-500 hover:text-white transition-colors"><ZoomIn size={28} /></button>
        </div>

        {/* Action Buttons */}
        <div className="absolute bottom-12 right-12 flex flex-col gap-8">
          <button
            onPointerDown={(e) => attack(e)}
            className="w-32 h-32 bg-red-600 hover:bg-red-700 text-white rounded-[2.5rem] shadow-[0_0_80px_rgba(220,38,38,0.3)] transition-all active:scale-90 flex items-center justify-center border-4 border-white/20 group relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-tr from-black/40 to-transparent" />
            <Crosshair size={56} className="group-active:scale-125 transition-transform relative z-10" />
          </button>

          <button
            onPointerDown={startCamping}
            className="bg-slate-800 hover:bg-slate-700 text-white px-12 py-6 rounded-3xl shadow-2xl transition-all active:scale-95 flex items-center gap-4 border border-white/10 group"
          >
            <LogOut size={28} className="group-hover:translate-x-1 transition-transform" />
            <span className="font-black text-base uppercase tracking-[0.3em]">Extract</span>
          </button>
        </div>

        {/* Class Selection Overlay */}
        {showClassSelect && (
          <div className="absolute inset-0 bg-slate-950/95 flex items-center justify-center backdrop-blur-3xl z-[100] p-12">
            <div className="max-w-6xl w-full">
              <div className="text-center mb-16">
                <h1 className="text-white font-black text-8xl tracking-tighter italic uppercase mb-4 animate-in fade-in slide-in-from-top-8 duration-700">Select Loadout</h1>
                <p className="text-slate-500 font-bold tracking-[0.5em] uppercase text-sm">Deployment Ready: Sector Alpha-9</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                {(['assault', 'sniper', 'shotgun', 'smg'] as WeaponType[]).map((type) => (
                  <button
                    key={type}
                    onClick={() => {
                      setSelectedClass(type);
                      myPlayerRef.current.weapon = type;
                      setShowClassSelect(false);
                    }}
                    className="group bg-slate-900 hover:bg-emerald-600/10 border-2 border-white/5 hover:border-emerald-500 p-10 rounded-[3rem] transition-all duration-500 flex flex-col items-center gap-8 text-center"
                  >
                    <div className="w-24 h-24 bg-slate-800 group-hover:bg-emerald-500 rounded-3xl flex items-center justify-center transition-colors duration-500">
                      {type === 'assault' && <Sword size={48} className="text-white" />}
                      {type === 'sniper' && <Target size={48} className="text-white" />}
                      {type === 'shotgun' && <Shield size={48} className="text-white" />}
                      {type === 'smg' && <Zap size={48} className="text-white" />}
                    </div>
                    <div>
                      <h3 className="text-white font-black text-3xl uppercase tracking-tighter mb-2 group-hover:text-emerald-500 transition-colors">{type}</h3>
                      <p className="text-slate-500 text-xs font-bold uppercase tracking-widest leading-relaxed">High precision tactical engagement specialist.</p>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 w-3/4" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Extraction Overlay */}
        {isCamping && (
          <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center backdrop-blur-2xl z-50">
            <div className="text-center max-w-xl p-16 bg-slate-900 rounded-[4rem] border border-white/10 shadow-[0_0_100px_rgba(245,158,11,0.1)]">
              <div className="text-amber-500 font-black text-8xl italic tracking-tighter mb-8 animate-pulse uppercase">Extracting</div>
              <div className="w-full bg-slate-800 h-6 rounded-full border border-white/5 p-1.5 mb-8 overflow-hidden">
                <div className="bg-amber-500 h-full rounded-full transition-all duration-100 shadow-[0_0_20px_rgba(245,158,11,0.5)]" style={{ width: `${(campProgress / 5) * 100}%` }} />
              </div>
              <div className="text-white font-black text-3xl tracking-[0.2em] uppercase mb-12">T-Minus: {Math.round((5 - campProgress) * 10) / 10}s</div>
              <button onClick={cancelCamping} className="text-slate-500 hover:text-white text-sm font-black uppercase tracking-[0.5em] underline decoration-4 underline-offset-[12px] transition-all">Abort Extraction</button>
            </div>
          </div>
        )}

        {/* Death Overlay */}
        {myPlayerRef.current.health <= 0 && !showClassSelect && (
          <div className="absolute inset-0 bg-red-950/90 flex items-center justify-center backdrop-blur-3xl z-[150] animate-in fade-in duration-1000">
            <div className="text-center">
              <div className="text-white font-black text-[12rem] italic tracking-tighter uppercase mb-4 leading-none animate-in zoom-in-95 duration-700">Wasted</div>
              <div className="text-red-500 font-black text-2xl tracking-[1em] uppercase mb-16">Operator Down in Sector Alpha-9</div>
              <div className="flex flex-col items-center gap-6">
                <div className="text-slate-400 font-bold uppercase tracking-widest text-sm">Deploying new operator...</div>
                <div className="w-64 h-1 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-white animate-progress" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
