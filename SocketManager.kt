package com.retailworld.warzone

import io.socket.client.IO
import io.socket.client.Socket
import org.json.JSONObject
import java.net.URISyntaxException

class SocketManager(private val url: String) {

    private var socket: Socket? = null

    fun connect(onConnect: (String) -> Unit, onUpdate: (Map<String, GameView.PlayerData>) -> Unit) {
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
                    players[id] = GameView.PlayerData(
                        id,
                        p.getDouble("x").toFloat(),
                        p.getDouble("y").toFloat(),
                        0, // Color would be parsed here
                        p.getInt("health")
                    )
                }
                onUpdate(players)
            }
            socket?.connect()
        } catch (e: URISyntaxException) {
            e.printStackTrace()
        }
    }

    fun sendMovement(x: Float, y: Float) {
        val data = JSONObject()
        data.put("x", x)
        data.put("y", y)
        socket?.emit("playerMovement", data)
    }

    fun attack() {
        socket?.emit("attack")
    }

    fun disconnect() {
        socket?.disconnect()
    }
}
