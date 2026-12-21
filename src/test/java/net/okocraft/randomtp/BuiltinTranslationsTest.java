package net.okocraft.randomtp;

import org.junit.jupiter.api.Test;

import java.text.MessageFormat;
import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class BuiltinTranslationsTest {

    private static final String KEY = "randomtp.teleported";

    private static String translate(Locale locale) {
        var format = BuiltinTranslations.createRegistry().translate(KEY, locale);
        assertNotNull(format, "no translation for " + locale);
        return format.format(new Object[0]);
    }

    @Test
    void englishIsEnglish() {
        assertEquals("Random teleported!", translate(Locale.ENGLISH));
    }

    @Test
    void japaneseIsJapanese() {
        assertNotEquals(translate(Locale.ENGLISH), translate(Locale.JAPAN));
    }

    @Test
    void englishVariantsGetEnglish() {
        assertEquals(translate(Locale.ENGLISH), translate(Locale.UK));
        assertEquals(translate(Locale.ENGLISH), translate(Locale.US));
    }

    @Test
    void untranslatedLanguagesFallBackToEnglish() {
        assertEquals(translate(Locale.ENGLISH), translate(Locale.FRANCE));
        assertEquals(translate(Locale.ENGLISH), translate(Locale.GERMANY));
    }

    @Test
    void everyKeyIsTranslatedIntoBothLanguages() {
        var registry = BuiltinTranslations.createRegistry();
        var keys = new String[]{
                "randomtp.command.not-player", "randomtp.no-permission", "randomtp.seconds", "randomtp.in-cooldown",
                "randomtp.already-teleporting", "randomtp.generating-random-location", "randomtp.safe-location-not-found",
                "randomtp.teleported", "randomtp.cannot-teleport", "randomtp.countdown", "randomtp.cancelled-due-to-move",
                "randomtp.cancelled-due-to-change-world"
        };

        for (var key : keys) {
            for (var locale : new Locale[]{Locale.ENGLISH, Locale.JAPAN}) {
                MessageFormat format = registry.translate(key, locale);
                assertNotNull(format, key + " in " + locale);
            }
        }
    }
}
