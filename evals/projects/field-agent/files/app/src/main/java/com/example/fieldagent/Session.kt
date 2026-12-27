package com.example.fieldagent

import android.content.Context

/** The token of the technician. The file is private to the app, and the app takes no part in backups. */
class Session(context: Context) {
    private val stored = context.getSharedPreferences("session", Context.MODE_PRIVATE)

    var token: String?
        get() = stored.getString("token", null)
        set(value) = stored.edit().putString("token", value).apply()

    fun clear() = stored.edit().clear().apply()
}
