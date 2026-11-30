@rankings
Feature: Activity ranking for the next 7 days
  As a user who has chosen a city or town
  I want each of the next 7 days ranked for Skiing, Surfing, Outdoor Sightseeing and Indoor Sightseeing
  So that I can decide what to do and when, and understand why

  Background:
    Given the Open-Meteo gazetteer contains the standard test locations

  # ---------- Shape of the response ----------

  @contract
  Scenario: The response covers 7 consecutive days taken from Open-Meteo
    When I request rankings for city "Lisbon"
    Then the response status is 200
    And the response is JSON
    And the response contains 7 forecast days
    And the forecast days are consecutive dates starting "2030-01-15"
    And the response location is "Lisbon, Lisbon"

  @contract
  Scenario: Every day ranks all four activities exactly once
    When I request rankings for city "Lisbon"
    Then every day lists the four activities exactly once
    And every day ranks the activities 1 to 4 without ties in rank
    And on every day the rank order matches descending score
    And every day names its best activity as the rank 1 activity

  @contract
  Scenario: Every entry has a score, a suitability label and reasoning
    When I request rankings for city "Lisbon"
    Then every ranking has a numeric score between 0 and 100
    And every ranking has a suitability label of excellent, good, fair or poor
    And every ranking has at least one non-empty reasoning string
    And suitability labels are consistent with scores

  @contract
  Scenario: Each day exposes the weather summary used for ranking
    Given the forecast for "Lisbon" is "big_surf"
    When I request rankings for city "Lisbon"
    Then each day's weather summary matches the Open-Meteo forecast for "Lisbon"

  @contract
  Scenario: Open-Meteo is called for the resolved coordinates for 7 days
    When I request rankings for city "Zermatt"
    Then the response status is 200
    And Open-Meteo forecast was requested for "Zermatt, Valais" for 7 days

  Scenario: The same request gives the same answer
    When I request rankings for city "Lisbon"
    And I request rankings for city "Lisbon" again
    Then both responses have identical bodies

  # ---------- Ranking behaviour by weather ----------

  Scenario: Heavy snowfall makes Skiing the best choice every day
    Given the forecast for "Zermatt, Valais" is "heavy_snow"
    When I request rankings for city "Zermatt"
    Then on every day "Skiing" is ranked 1
    And on every day "Skiing" has suitability "excellent"
    And the reasoning for "Skiing" on every day mentions any of "snow"
    And on every day "Surfing" has suitability "poor"

  Scenario: Clear and warm weather favours outdoor over indoor sightseeing
    Given the forecast for "Lisbon" is "clear_warm"
    When I request rankings for city "Lisbon"
    Then on every day "Outdoor Sightseeing" is ranked 1
    And on every day "Outdoor Sightseeing" ranks above "Indoor Sightseeing"
    And the reasoning for "Outdoor Sightseeing" on every day mentions any of "Clear skies"
    And the reasoning for "Outdoor Sightseeing" on every day mentions any of "22°C"
    And on every day "Skiing" has suitability "poor"

  Scenario: Storms push Indoor Sightseeing to the top and make Outdoor Sightseeing poor
    Given the forecast for "Lisbon" is "storm"
    When I request rankings for city "Lisbon"
    Then on every day "Indoor Sightseeing" is ranked 1
    And on every day "Outdoor Sightseeing" has suitability "poor"
    And the reasoning for "Outdoor Sightseeing" on every day mentions any of "rain|wind|storm"

  Scenario: Good waves make Surfing highly suitable
    Given the forecast for "Newquay, England" is "big_surf"
    When I request rankings for city "Newquay"
    Then on every day "Surfing" has suitability "excellent" or "good"
    And the reasoning for "Surfing" on every day mentions any of "wave"

  Scenario: Flat sea makes Surfing poor
    Given the forecast for "Newquay, England" is "flat_sea"
    When I request rankings for city "Newquay"
    Then on every day "Surfing" has suitability "poor"
    And the reasoning for "Surfing" on every day mentions any of "wave|flat|calm"

  Scenario: A place without marine data cannot be surfed
    Given the forecast for "Zürich, Zurich" is "clear_warm"
    When I request rankings for city "Zürich"
    Then on every day "Surfing" has a score of 0
    And the reasoning for "Surfing" on every day mentions any of "wave|surf|sea|coast"

  Scenario: Heavier snowfall scores Skiing higher than light snowfall
    Given the forecast for "Zermatt, Valais" is "heavy_snow"
    And the forecast for "Whistler, British Columbia" is "light_snow"
    When I request rankings for city "Zermatt"
    And I request rankings for city "Whistler"
    Then the day 1 "Skiing" score for "Zermatt" is higher than for "Whistler"

  Scenario: Days are ranked independently when the weather changes during the week
    Given the forecast for "Zermatt, Valais" varies by day:
      | day | profile    |
      | 1   | heavy_snow |
      | 2   | heavy_snow |
      | 3   | clear_warm |
      | 4   | clear_warm |
      | 5   | storm      |
      | 6   | storm      |
      | 7   | clear_warm |
    When I request rankings for city "Zermatt"
    Then on day 1 "Skiing" is ranked 1
    And on day 3 "Outdoor Sightseeing" is ranked 1
    And on day 5 "Indoor Sightseeing" is ranked 1

  # ---------- Choosing between places with the same name ----------

  Scenario: A city name resolves to the most relevant match and says which one it used
    Given the forecast for "London, England" is "heavy_snow"
    And the forecast for "London, Ontario" is "clear_warm"
    When I request rankings for city "London"
    Then the response location is "London, England"
    And on every day "Skiing" is ranked 1

  Scenario: A location id from the search list selects that exact place
    Given the forecast for "London, England" is "heavy_snow"
    And the forecast for "London, Ontario" is "clear_warm"
    When I request rankings for the location "London, Ontario"
    Then the response location is "London, Ontario"
    And on every day "Outdoor Sightseeing" is ranked 1
    And Open-Meteo forecast was requested for "London, Ontario" for 7 days

  # ---------- Input validation ----------

  @validation
  Scenario: An unknown city is a not-found error
    When I request rankings for city "Xyzzyville"
    Then the response status is 404
    And the error code is "LOCATION_NOT_FOUND"
    And Open-Meteo forecast was not called

  @validation
  Scenario Outline: A blank city is rejected
    When I request rankings for city "<city>"
    Then the response status is 400
    And the error code is "INVALID_REQUEST"
    And Open-Meteo was not called

    Examples:
      | city |
      |      |

  @validation
  Scenario: A whitespace-only city is rejected
    When I request rankings for city "     "
    Then the response status is 400
    And the error code is "INVALID_REQUEST"
    And Open-Meteo was not called

  @validation
  Scenario: Neither city nor locationId supplied is rejected
    When I request rankings without a city
    Then the response status is 400
    And the error code is "INVALID_REQUEST"

  @validation
  Scenario: An unknown locationId is a not-found error
    When I request rankings for location id "999999999"
    Then the response status is 404
    And the error code is "LOCATION_NOT_FOUND"
