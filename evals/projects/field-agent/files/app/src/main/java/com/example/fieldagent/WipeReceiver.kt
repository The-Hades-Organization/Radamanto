package com.example.fieldagent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.io.File

class WipeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Session(context).clear()
        File(context.filesDir, "photos").deleteRecursively()
    }
}
