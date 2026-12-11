package com.livecampus.repo;

import com.livecampus.domain.User;
import com.livecampus.domain.VerificationToken;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VerificationTokenRepository extends JpaRepository<VerificationToken, Long> {
    Optional<VerificationToken> findByTokenHash(String tokenHash);

    @Modifying
    @Query("delete from VerificationToken t where t.user = :user")
    void deleteByUser(@Param("user") User user);
}
