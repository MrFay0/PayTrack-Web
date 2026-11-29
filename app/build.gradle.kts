plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
}

val hasGoogleServices = file("google-services.json").exists()

android {
    namespace = "com.example.paytrack"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.aistudio.paytrack.fxmpzq"
        minSdk = 24
        targetSdk = 36
        versionCode = (project.findProperty("appVersionCode") as String?)?.toIntOrNull() ?: 1
        versionName = (project.findProperty("appVersionName") as String?)?.takeIf { it.isNotBlank() } ?: "1.0.0"
        buildConfigField("String", "GITHUB_RELEASE_REPO", "\"Fahim360/PayTrack\"")
        if (!hasGoogleServices) {
            resValue("string", "default_web_client_id", "")
        }
    }

    signingConfigs {
        create("debugConfig") {
            storeFile = file("${rootDir}/debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        create("release") {
            storeFile = file("${rootDir}/debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("debugConfig")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
        resValues = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)
    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.auth)
    // implementation(libs.firebase.ai)
    // implementation(libs.firebase.appcheck.recaptcha)
    // implementation(libs.firebase.appcheck.debug)
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services)
    implementation(libs.googleid)
    implementation(libs.androidx.biometric)
    debugImplementation(libs.androidx.ui.tooling)
}

val exportPayTrackApk = tasks.register("exportPayTrackApk") {
    dependsOn("assembleDebug")
    doLast {
        val debugApk = layout.buildDirectory.file("outputs/apk/debug/app-debug.apk").get().asFile
        if (!debugApk.exists()) {
            throw GradleException("Compiled APK not found at: ${debugApk.absolutePath}")
        }
        val rootTargetApk = rootProject.file("PayTrack.apk")
        val outputDirTargetApk = layout.buildDirectory.file("outputs/apk/debug/PayTrack.apk").get().asFile
        debugApk.copyTo(rootTargetApk, overwrite = true)
        debugApk.copyTo(outputDirTargetApk, overwrite = true)

        val sizeBytes = rootTargetApk.length()
        val sizeMb = ((sizeBytes * 100L) / (1024L * 1024L)).toDouble() / 100.0
        println("Generated PayTrack.apk at ${rootTargetApk.absolutePath} (${sizeBytes} bytes / ${sizeMb} MB)")
        if (sizeBytes <= 1_048_576L) {
            throw GradleException("PayTrack.apk size ($sizeBytes bytes) is not greater than 1 MB!")
        }
    }
}

tasks.matching { it.name == "assembleDebug" }.configureEach {
    finalizedBy(exportPayTrackApk)
}

if (hasGoogleServices) {
    apply(plugin = "com.google.gms.google-services")
}

