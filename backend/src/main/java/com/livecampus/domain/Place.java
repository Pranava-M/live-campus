package com.livecampus.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Getter
@Setter
@NoArgsConstructor
public class Place {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PlaceType type = PlaceType.OTHER;

    private String location;

    /** Optional. Without a capacity only the number of check-ins is shown. */
    private Integer capacity;

    /** How long a check-in stays valid before it fades out automatically. */
    @Column(nullable = false)
    private int ttlMinutes = 45;

    @Column(nullable = false)
    private boolean active = true;

    @Column(nullable = false, unique = true)
    private String qrCode;
}
