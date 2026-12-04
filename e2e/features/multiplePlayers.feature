Feature: Multiple players

  The matchmaking queue is in memory, so this scenario requires an isolated E2E backend with no other players already queued.

  Scenario: A player waits in the 1v1 queue when no opponent is queued
    Given a user is logged in and no other users are queued
    When the user opens the 1 vs 1 page
    And the user clicks Play
    Then the user sees the matchmaking queue
    And the user stays in the queue for 3 seconds
