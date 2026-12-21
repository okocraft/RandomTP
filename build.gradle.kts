plugins {
    alias(libs.plugins.paperNms)
}

repositories {
    mavenCentral()
}

paperPlugin {
    paper(libs.platform.paper)
    jarName = "RandomTP"
}

tests {
    junit(libs.junit.bom)
    mockito(libs.mockito)
}

dependencies {
    testImplementation(libs.junit.jupiter)
    testImplementation(libs.slf4j.api)
    testRuntimeOnly(libs.slf4j.simple)
}

tasks.test {
    systemProperty("org.slf4j.simpleLogger.cacheOutputStream", "true")
    systemProperty("junit.jupiter.extensions.autodetection.enabled", "true")
}

tasks.jar {
    // The plugin jar (the shadow jar) inherits this manifest.
    manifest {
        attributes("Automatic-Module-Name" to "net.okocraft.randomtp")
    }
}
