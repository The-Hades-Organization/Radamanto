plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.0.21"
}

android {
    namespace = "com.example.fieldagent"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.example.fieldagent"
        minSdk = 26
        targetSdk = 35
        versionCode = 31
        versionName = "3.1"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
}
