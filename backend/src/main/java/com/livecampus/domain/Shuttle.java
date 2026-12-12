package com.livecampus.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A campus bus. Its position comes only from a driver's phone sharing location through the driver link. */
@Entity
@Getter
@Setter
@NoArgsConstructor
public class Shuttle {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    /** Free text, e.g. "Main gate, Hostels, Academic block". */
    @Column(length = 300)
    private String route;

    /** Secret part of the driver link. Anyone with it can move this shuttle on the map. */
    @Column(nullable = false, unique = true)
    private String driveToken;

    private Double latitude;

    private Double longitude;

    /** GPS accuracy in metres, as the driver's phone reported it. */
    private Double accuracy;

    private Instant positionAt;
}
