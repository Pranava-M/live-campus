package com.livecampus.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;

/** A campus bus. Its position comes only from a driver's phone sharing location through the driver link. */
@Entity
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

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public String getDriveToken() {
        return driveToken;
    }

    public void setDriveToken(String driveToken) {
        this.driveToken = driveToken;
    }

    public Double getLatitude() {
        return latitude;
    }

    public void setLatitude(Double latitude) {
        this.latitude = latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public void setLongitude(Double longitude) {
        this.longitude = longitude;
    }

    public Double getAccuracy() {
        return accuracy;
    }

    public void setAccuracy(Double accuracy) {
        this.accuracy = accuracy;
    }

    public Instant getPositionAt() {
        return positionAt;
    }

    public void setPositionAt(Instant positionAt) {
        this.positionAt = positionAt;
    }
}
