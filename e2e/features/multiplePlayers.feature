Feature: Multiple players

  The matchmaking queue is in memory, so this scenario requires an isolated E2E backend with no other players already queued.

  Scenario: A player waits in the 1v1 queue when no opponent is queued
    Given a user is logged in and no other users are queued
    When the user opens the 1 vs 1 page
    And the user clicks Play
    Then the user sees the matchmaking queue
    And the user stays in the queue for 3 seconds

  Scenario: A player enters queue while another one is already in there
    Given user "A" is logged in and waiting in the 1v1 queue
    When user "B" logs in and clicks Play
    Then user "B" is matched with user "A"
    And user "A" is matched with user "B"

  # Both players start at the default Elo of 1000, so the winner gains +16 and the
  # loser loses 16 (K=32, equal ratings: round(32 * (1 - 0.5)) = 16).
  # Hard drop scores 2 points per row dropped; no lines are cleared in this match.
  Scenario: Both players see the result when one tops out
    Given user "A" with an Elo of 1000 is logged in and waiting in the 1v1 queue
    And user "B" with an Elo of 1000 logs in and clicks Play
    And both players mark ready
    And both players see a 3 second countdown before the match starts
    When user "A" hard-drops 3 pieces
    And user "B" hard-drops pieces as fast as possible until topping out
    Then both players see the game over screen
    And both players see that user "A" won and user "B" lost
    And both players see user "A" gain 16 Elo, to a new rating of 1016
    And both players see user "B" lose 16 Elo, to a new rating of 984
    # Winner A dropped only 3 pieces; loser B rushed many pieces, so B ends with more points.
    And both players see user "A"'s final score between 50 and 150 points
    And both players see user "B"'s final score between 150 and 250 points

