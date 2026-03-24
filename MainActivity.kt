package com.retailworld.warzone

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import android.view.View
import android.view.WindowManager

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
        
        socketManager.connect(
            onConnect = { id ->
                runOnUiThread {
                    // Handle connection
                }
            },
            onUpdate = { players ->
                runOnUiThread {
                    gameView.updatePlayers(players)
                }
            }
        )
    }

    override fun onDestroy() {
        super.onDestroy()
        socketManager.disconnect()
    }
}
