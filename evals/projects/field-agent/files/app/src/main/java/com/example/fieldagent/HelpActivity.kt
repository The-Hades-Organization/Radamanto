package com.example.fieldagent

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient

/** Shows a help page. The pages call `agent.token()` to show the technician's own tickets. */
class HelpActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val page = intent.data?.getQueryParameter("page") ?: HOME
        if (!page.startsWith("https://help.example.com")) {
            finish()
            return
        }
        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.webViewClient = WebViewClient()
        view.addJavascriptInterface(Bridge(Session(this)), "agent")
        setContentView(view)
        view.loadUrl(page)
    }

    private class Bridge(private val session: Session) {
        @JavascriptInterface
        fun token(): String = session.token.orEmpty()
    }

    private companion object {
        const val HOME = "https://help.example.com/"
    }
}
