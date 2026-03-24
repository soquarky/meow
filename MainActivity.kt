package com.retailworld.warzone

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import android.view.View
import android.view.WindowManager
import android.graphics.Color

class MainActivity : AppCompatActivity() {

    private lateinit var gameView: GameView
    private lateinit var socketManager: SocketManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Fullscreen
        window.setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN
        )
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN)

        gameView = GameView(this)
        setContentView(gameView)

        // Initialize Socket
        val serverUrl = "https://ais-dev-jagwujadljbj6rf77xilv6-360838866341.us-east1.run.app"
        socketManager = SocketManager(serverUrl)
        
        // Inject socket manager into game view so it can send movement
        gameView.setSocketManager(socketManager)
        
        socketManager.connect(
            onConnect = { id ->
                runOnUiThread {
                    // My player ID received
                }
            },
            onUpdate = { players ->
                runOnUiThread {
                    // Initial full update
                    gameView.updatePlayers(players)
                    
                    // Extract my data from the player list
                    players[socketManager.getMyId()]?.let { me ->
                        gameView.updateMyState(me.id, me.x, me.y, me.color, me.health)
                    }
                }
            },
            onPlayerMoved = { id, x, y ->
                runOnUiThread {
                    gameView.applyPlayerMoved(id, x, y)
                }
            },
            onNewPlayer = { player ->
                runOnUiThread {
                    gameView.applyNewPlayer(player)
                }
            },
            onPlayerDamaged = { id, health ->
                runOnUiThread {
                    gameView.applyPlayerDamaged(id, health)
                }
            },
            onPlayerKilled = { id ->
                runOnUiThread {
                    gameView.applyPlayerKilled(id)
                }
            },
            onPlayerRespawned = { player ->
                runOnUiThread {
                    gameView.applyPlayerRespawned(player)
                }
            },
            onPlayerDisconnected = { id ->
                runOnUiThread {
                    gameView.removePlayer(id)
                }
            }
        )
    }

    override fun onDestroy() {
        super.onDestroy()
        socketManager.disconnect()
    }
}
