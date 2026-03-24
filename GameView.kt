package com.retailworld.warzone

import android.content.Context
import android.graphics.*
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import java.util.concurrent.ConcurrentHashMap

class GameView(context: Context, attrs: AttributeSet? = null) : SurfaceView(context, attrs), SurfaceHolder.Callback, Runnable {

    private var thread: Thread? = null
    private var running = false
    private val holder: SurfaceHolder = getHolder()
    private val paint = Paint()

    // Game State
    private var myX = 5000f
    private var myY = 5000f
    private var myColor = Color.BLUE
    private var myHealth = 100
    private var myId = ""
    
    private val players = ConcurrentHashMap<String, PlayerData>()
    private val WORLD_SIZE = 10000f
    private var zoom = 0.8f
    
    // Input
    private var joystickX = 0f
    private var joystickY = 0f
    private var isStylusActive = false
    private var stylusPressure = 0f
    
    // Attack button
    private val attackButtonRadius = 80f

    // Socket reference
    private var socketManager: SocketManager? = null

    init {
        holder.addCallback(this)
        paint.isAntiAlias = true
    }

    data class PlayerData(
        val id: String, 
        var x: Float, 
        var y: Float, 
        var color: Int, 
        var health: Int,
        var kills: Int = 0,
        var armor: Int = 100,
        var energy: Int = 100
    )

    fun setSocketManager(manager: SocketManager) {
        socketManager = manager
    }

    fun updatePlayers(newPlayers: Map<String, PlayerData>) {
        players.clear()
        players.putAll(newPlayers)
    }

    fun updateMyState(id: String, x: Float, y: Float, color: Int, health: Int) {
        myId = id
        myX = x
        myY = y
        myColor = color
        myHealth = health
    }
    
    // Incremental update methods for socket events
    fun applyPlayerMoved(id: String, x: Float, y: Float) {
        players[id]?.let {
            it.x = x
            it.y = y
        }
    }
    
    fun applyPlayerDamaged(id: String, newHealth: Int) {
        if (id == myId) {
            myHealth = newHealth
        } else {
            players[id]?.health = newHealth
        }
    }
    
    fun applyPlayerKilled(id: String) {
        if (id == myId) {
            myHealth = 0
        } else {
            players[id]?.health = 0
        }
    }
    
    fun applyPlayerRespawned(p: PlayerData) {
        if (p.id == myId) {
            myX = p.x
            myY = p.y
            myHealth = p.health
        } else {
            players[p.id] = p
        }
    }
    
    fun applyNewPlayer(p: PlayerData) {
        if (p.id != myId) {
            players[p.id] = p
        }
    }
    
    fun removePlayer(id: String) {
        players.remove(id)
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        running = true
        thread = Thread(this)
        thread?.start()
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        running = false
        thread?.join()
    }

    override fun run() {
        while (running) {
            if (!holder.surface.isValid) continue
            val canvas = holder.lockCanvas()
            update()
            draw(canvas)
            holder.unlockCanvasAndPost(canvas)
            Thread.sleep(16) // ~60fps
        }
    }

    private fun update() {
        val speed = 15f
        if (joystickX != 0f || joystickY != 0f) {
            val length = Math.sqrt((joystickX * joystickX + joystickY * joystickY).toDouble()).toFloat()
            myX += (joystickX / length) * speed
            myY += (joystickY / length) * speed
            
            myX = myX.coerceIn(0f, WORLD_SIZE)
            myY = myY.coerceIn(0f, WORLD_SIZE)
            
            // Send movement to server
            socketManager?.sendMovement(myX, myY)
        }
    }

    override fun draw(canvas: Canvas) {
        super.draw(canvas)
        canvas.drawColor(Color.parseColor("#0f172a"))

        val centerX = width / 2f
        val centerY = height / 2f

        canvas.save()
        canvas.scale(zoom, zoom, centerX, centerY)
        canvas.translate(centerX - myX, centerY - myY)

        // Draw World
        paint.color = Color.parseColor("#14532d")
        canvas.drawRect(0f, 0f, WORLD_SIZE, WORLD_SIZE, paint)

        // Draw Grid
        paint.color = Color.argb(10, 255, 255, 255)
        paint.strokeWidth = 2f
        for (i in 0..WORLD_SIZE.toInt() step 500) {
            canvas.drawLine(i.toFloat(), 0f, i.toFloat(), WORLD_SIZE, paint)
            canvas.drawLine(0f, i.toFloat(), WORLD_SIZE, i.toFloat(), paint)
        }

        // Draw Players
        players.values.forEach { p ->
            if (p.id != myId) drawPlayer(canvas, p.x, p.y, p.color, p.health, p.id.take(4))
        }
        
        // Draw Me
        drawPlayer(canvas, myX, myY, myColor, myHealth, "YOU")

        canvas.restore()

        // Draw UI (Joystick, Attack Button)
        drawUI(canvas)
    }

    private fun drawPlayer(canvas: Canvas, x: Float, y: Float, color: Int, health: Int, name: String) {
        if (health <= 0) return
        
        // Shadow
        paint.color = Color.argb(80, 0, 0, 0)
        canvas.drawCircle(x + 5, y + 5, 30f, paint)

        // Body
        paint.color = color
        canvas.drawCircle(x, y, 30f, paint)
        
        // Eyes
        paint.color = Color.WHITE
        canvas.drawCircle(x - 10, y - 8, 8f, paint)
        canvas.drawCircle(x + 10, y - 8, 8f, paint)
        paint.color = Color.BLACK
        canvas.drawCircle(x - 10, y - 8, 4f, paint)
        canvas.drawCircle(x + 10, y - 8, 4f, paint)

        // Health Bar
        paint.color = Color.RED
        canvas.drawRect(x - 35, y - 60, x + 35, y - 50, paint)
        paint.color = Color.GREEN
        canvas.drawRect(x - 35, y - 60, x - 35 + (70 * health / 100f), y - 50, paint)

        // Name
        paint.color = Color.WHITE
        paint.textSize = 20f
        paint.textAlign = Paint.Align.CENTER
        canvas.drawText(name, x, y + 65, paint)
    }

    private fun drawUI(canvas: Canvas) {
        // Joystick Base
        paint.color = Color.argb(50, 255, 255, 255)
        canvas.drawCircle(200f, height - 200f, 100f, paint)
        
        // Joystick Knob
        paint.color = Color.argb(100, 255, 255, 255)
        canvas.drawCircle(200f + joystickX * 60, height - 200f + joystickY * 60, 50f, paint)

        // Attack Button (right side)
        paint.color = Color.argb(70, 255, 0, 0)
        canvas.drawCircle(width - 150f, height - 200f, attackButtonRadius, paint)
        paint.color = Color.WHITE
        paint.textSize = 30f
        paint.textAlign = Paint.Align.CENTER
        canvas.drawText("ATK", width - 150f, height - 190f, paint)

        // Stylus Indicator
        if (isStylusActive) {
            paint.color = Color.YELLOW
            paint.textSize = 30f
            paint.textAlign = Paint.Align.LEFT
            canvas.drawText("STYLUS ACTIVE (P: ${String.format("%.2f", stylusPressure)})", 50f, 100f, paint)
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val x = event.x
        val y = event.y
        
        // Detect Stylus
        isStylusActive = event.getToolType(0) == MotionEvent.TOOL_TYPE_STYLUS
        stylusPressure = event.pressure

        // Check if attack button was pressed
        val attackDist = Math.sqrt(
            Math.pow((x - (width - 150f)).toDouble(), 2.0) + 
            Math.pow((y - (height - 200f)).toDouble(), 2.0)
        ).toFloat()
        
        if (attackDist < attackButtonRadius && event.action == MotionEvent.ACTION_DOWN) {
            socketManager?.attack(stylusPressure)
            return true
        }

        when (event.action) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                // Joystick logic
                val dx = x - 200f
                val dy = y - (height - 200f)
                val dist = Math.sqrt((dx * dx + dy * dy).toDouble()).toFloat()
                if (dist < 200f) {
                    joystickX = (dx / 100f).coerceIn(-1f, 1f)
                    joystickY = (dy / 100f).coerceIn(-1f, 1f)
                }
            }
            MotionEvent.ACTION_UP -> {
                joystickX = 0f
                joystickY = 0f
            }
        }
        return true
    }
}
