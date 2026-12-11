package com.livecampus.repo;

import com.livecampus.domain.CheckIn;
import com.livecampus.domain.Place;
import com.livecampus.domain.User;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CheckInRepository extends JpaRepository<CheckIn, Long> {

    /** Rows of [placeId, activeCount]. */
    @Query("select c.place.id, count(c) from CheckIn c where c.expiresAt > :now group by c.place.id")
    List<Object[]> countActive(@Param("now") Instant now);

    @Query("select count(c) from CheckIn c where c.place = :place and c.expiresAt > :now")
    long countActiveAt(@Param("place") Place place, @Param("now") Instant now);

    Optional<CheckIn> findFirstByUserAndExpiresAtAfterOrderByCreatedAtDesc(User user, Instant now);

    @Modifying
    @Query("update CheckIn c set c.expiresAt = :now where c.user = :user and c.expiresAt > :now")
    int endActive(@Param("user") User user, @Param("now") Instant now);

    @Modifying
    @Query("delete from CheckIn c where c.expiresAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);

    @Modifying
    @Query("delete from CheckIn c where c.user = :user")
    void deleteByUser(@Param("user") User user);

    @Modifying
    @Query("delete from CheckIn c where c.place = :place")
    void deleteByPlace(@Param("place") Place place);
}
