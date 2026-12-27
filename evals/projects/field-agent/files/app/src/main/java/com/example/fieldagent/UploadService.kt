package com.example.fieldagent

import android.app.Service
import android.content.Intent
import android.os.IBinder
import java.io.File
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.thread

/** Sends one photo. VisitsActivity starts it with the name of a file it wrote. */
class UploadService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, id: Int): Int {
        val name = intent?.getStringExtra("photo")
        if (name == null) {
            stopSelf(id)
            return START_NOT_STICKY
        }
        thread {
            try {
                send(File(File(filesDir, "photos"), name))
            } finally {
                stopSelf(id)
            }
        }
        return START_REDELIVER_INTENT
    }

    private fun send(photo: File) {
        val connection = URL("https://api.example.com/photos").openConnection() as HttpsURLConnection
        connection.requestMethod = "POST"
        connection.doOutput = true
        connection.setRequestProperty("Authorization", "Bearer ${Session(this).token}")
        connection.outputStream.use { target -> photo.inputStream().use { it.copyTo(target) } }
        if (connection.responseCode == 200) photo.delete()
        connection.disconnect()
    }
}
