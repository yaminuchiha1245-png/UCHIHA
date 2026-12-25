package com.uchiha.debtstore;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Only plain names inside the two shared folders can be asked for by another app. */
public class ShareTest {
    @Test public void aNameCannotLeaveItsFolder() {
        for (String good : new String[]{"كشف أبو خالد 25-12-2026.pdf", "barcode_123.jpg", "a..b.csv", "...pdf"}) assertTrue(good, Share.plain(good));
        for (String bad : new String[]{"", ".", "..", "../book/book", "a/b", "a\\b", "x\0.pdf"}) assertFalse(bad, Share.plain(bad));
    }
}
