plugins {
    id("com.android.application")
}

android {
    namespace = "com.polisync.kejetiamarket"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.polisync.kejetiamarket"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
