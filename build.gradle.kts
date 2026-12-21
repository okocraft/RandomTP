plugins {
    alias(libs.plugins.paperPlugin)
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
}

tasks.jar {
    // The plugin jar (the shadow jar) inherits this manifest.
    manifest {
        attributes("Automatic-Module-Name" to "net.okocraft.randomtp")
    }
}
