package com.retailworld.warzone

import io.socket.client.IO
import io.socket.client.Socket
import org.json.JSONObject
import java.net.URISyntaxException

class SocketManager(private val url: String) {

    private var socket: Socket? = null

    fun connect(
        onConnect: (String) -> Unit,
        onUpdate: (Map<String, GameView.PlayerData>) -> Unit,
        onPlayerMoved: (String, Float, Float) -> Unit = { _, _, _ -> },
        onNewPlayer: (GameView.PlayerData) -> Unit = {},
        onPlayerDamaged: (String, Int) -> Unit = { _, _ -> },
        onPlayerKilled: (String) -> Unit = {},
        onPlayerRespawned: (GameView.PlayerData) -> Unit = {},
        onPlayerDisconnected: (String) -> Unit = {}
    ) {
        try {
            socket = IO.socket(url)
            
            socket?.on(Socket.EVENT_CONNECT) {
                onConnect(socket?.id() ?: "")
            }
            
            socket?.on("currentPlayers") { args ->
                val data = args[0] as JSONObject
                val players = mutableMapOf<String, GameView.PlayerData>()
                data.keys().forEach { id ->
                    val p = data.getJSONObject(id)
                    players[id] = parsePlayerData(id, p)
                }
                onUpdate(players)
            }
            
            socket?.on("newPlayer") { args ->
                val data = args[0] as JSONObject
                val id = data.getString("id")
                val player = parsePlayerData(id, data)
                onNewPlayer(player)
            }
            
            socket?.on("playerMoved") { args ->
                val data = args[0] as JSONObject
                val id = data.getString("id")
                val x = data.getDouble("x").toFloat()
                val y = data.getDouble("y").toFloat()
                onPlayerMoved(id, x, y)
            }
            
            socket?.on("playerDamaged") { args ->
                val data = args[0] as JSONObject
                val id = data.getString("id")
                val health = data.getInt("health")
                onPlayerDamaged(id, health)
            }
            
            socket?.on("playerKilled") { args ->
                val data = args[0] as JSONObject
                val id = data.getString("id")
                onPlayerKilled(id)
            }
            
            socket?.on("playerRespawned") { args ->
                val data = args[0] as JSONObject
                val id = data.getString("id")
                val player = parsePlayerData(id, data)
                onPlayerRespawned(player)
            }
            
            socket?.on("playerDisconnected") { args ->
                val id = args[0] as String
                onPlayerDisconnected(id)
            }
            
            socket?.connect()
        } catch (e: URISyntaxException) {
            e.printStackTrace()
        }
    }
    
    private fun parsePlayerData(id: String, json: JSONObject): GameView.PlayerData {
        val colorStr = json.optString("color", "hsl(200, 70%, 50%)")
        val color = parseHSLColor(colorStr)
        
        return GameView.PlayerData(
            id = id,
            x = json.getDouble("x").toFloat(),
            y = json.getDouble("y").toFloat(),
            color = color,
            health = json.getInt("health"),
            kills = json.optInt("kills", 0),
            armor = json.optInt("armor", 100),
            energy = json.optInt("energy", 100)
        )
    }
    
    private fun parseHSLColor(hslString: String): Int {
        // Parse "hsl(H, S%, L%)" format
        try {
            val parts = hslString.substringAfter("hsl(").substringBefore(")").split(",")
            val h = parts[0].trim().toFloat()
            val s = parts[1].trim().trimEnd('%').toFloat() / 100f
            val l = parts[2].trim().trimEnd('%').toFloat() / 100f
            return hslToRgb(h, s, l)
        } catch (e: Exception) {
            return android.graphics.Color.BLUE // fallback
        }
    }
    
    private fun hslToRgb(h: Float, s: Float, l: Float): Int {
        val c = (1 - Math.abs(2 * l - 1)) * s
        val x = c * (1 - Math.abs((h / 60) % 2 - 1))
        val m = l - c / 2
        
        val (r1, g1, b1) = when {
            h < 60 -> Triple(c, x, 0f)
            h < 120 -> Triple(x, c, 0f)
            h < 180 -> Triple(0f, c, x)
            h < 240 -> Triple(0f, x, c)
            h < 300 -> Triple(x, 0f, c)
            else -> Triple(c, 0f, x)
        }
        
        val r = ((r1 + m) * 255).toInt()
        val g = ((g1 + m) * 255).toInt()
        val b = ((b1 + m) * 255).toInt()
        
        return android.graphics.Color.rgb(r, g, b)
    }

    fun sendMovement(x: Float, y: Float) {
        val data = JSONObject()
        data.put("x", x)
        data.put("y", y)
        socket?.emit("playerMovement", data)
    }

    fun attack(pressure: Float = 1.0f) {
        val data = JSONObject()
        data.put("pressure", pressure)
        socket?.emit("attack", data)
    }

    fun disconnect() {
        socket?.disconnect()
    }
}
