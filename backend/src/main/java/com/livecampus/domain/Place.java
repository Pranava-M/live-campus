package com.livecampus.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;

/**
 * A place with a CCTV camera. Its crowd number comes only from the camera counter program,
 * which proves which place it is with the place's secret camera key.
 */
@Entity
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

    /** Optional. Without a capacity only the number of people is shown. */
    private Integer capacity;

    @Column(nullable = false)
    private boolean active = true;

    /** SHA-256 of the camera key. The key itself is shown to the admin once and never stored. */
    @Column(unique = true)
    private String cameraKeyHash;

    /** People the camera saw in its latest count. */
    private Integer peopleCount;

    /** When the camera sent that count. */
    private Instant countAt;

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

    public PlaceType getType() {
        return type;
    }

    public void setType(PlaceType type) {
        this.type = type;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public Integer getCapacity() {
        return capacity;
    }

    public void setCapacity(Integer capacity) {
        this.capacity = capacity;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public String getCameraKeyHash() {
        return cameraKeyHash;
    }

    public void setCameraKeyHash(String cameraKeyHash) {
        this.cameraKeyHash = cameraKeyHash;
    }

    public Integer getPeopleCount() {
        return peopleCount;
    }

    public void setPeopleCount(Integer peopleCount) {
        this.peopleCount = peopleCount;
    }

    public Instant getCountAt() {
        return countAt;
    }

    public void setCountAt(Instant countAt) {
        this.countAt = countAt;
    }
}
