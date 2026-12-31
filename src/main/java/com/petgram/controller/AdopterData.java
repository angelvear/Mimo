package com.petgram.controller;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AdopterData(
        @Size(max=150) String fullName,
        @Pattern(regexp="|[A-Za-z0-9][A-Za-z0-9 -]{3,30}[A-Za-z0-9]") String documentId,
        @Size(max=25) @Pattern(regexp="|[+]?([ ()-]*[0-9]){6,15}") String phone,
        @Email @Size(max=255) String email,
        @Size(max=250) String address,
        @Size(max=100) String city,
        @Pattern(regexp="|[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]") String postalCode,
        @Size(max=1000) String notes) {

    public AdopterData {
        fullName = clean(fullName);
        documentId = clean(documentId);
        phone = clean(phone);
        email = clean(email);
        address = clean(address);
        city = clean(city);
        postalCode = clean(postalCode);
        notes = clean(notes);
    }

    private static String clean(String value) {
        return value == null ? "" : value.strip();
    }

    public boolean empty() {
        return fullName.isEmpty() && documentId.isEmpty() && phone.isEmpty() && email.isEmpty()
                && address.isEmpty() && city.isEmpty() && postalCode.isEmpty() && notes.isEmpty();
    }
}