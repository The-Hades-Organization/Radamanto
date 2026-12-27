package com.example.fieldagent

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.ListView
import java.io.File

/** Lists the photos that wait to be sent; a tap sends one. */
class VisitsActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val names = File(filesDir, "photos").list()?.sorted().orEmpty()
        val list = ListView(this)
        list.adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, names)
        list.setOnItemClickListener { _, _, position, _ ->
            startService(Intent(this, UploadService::class.java).putExtra("photo", names[position]))
        }
        setContentView(list)
    }
}
