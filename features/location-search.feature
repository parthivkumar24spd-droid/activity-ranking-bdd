@locations
Feature: Location search with partial names
  As a user typing a city or town name
  I want to see possible matches as I type
  So that I can pick the exact place I mean before asking for activity rankings

  Background:
    Given the Open-Meteo gazetteer contains the standard test locations

  @contract
  Scenario: A partial name returns the list of possible matches
    When I search locations for "Lon"
    Then the response status is 200
    And the response is JSON
    And the location results include "London, England"
    And the location results include "London, Ontario"
    And the location results include "Londrina, Paraná"
    And every location result name starts with "Lon" ignoring case
    And Open-Meteo geocoding was queried for "Lon"

  @contract
  Scenario: Each match carries what a front end needs to render and disambiguate it
    When I search locations for "London"
    Then the response status is 200
    And every location result has id, name, country, countryCode, latitude and longitude
    And every location result has a displayName including its region and country

  Scenario: An exact name still returns every place sharing that name
    When I search locations for "London"
    Then the location results include "London, England"
    And the location results include "London, Ontario"
    And the location results do not include "Londrina, Paraná"

  Scenario Outline: Matching ignores case and surrounding whitespace
    When I search locations for "<query>"
    Then the response status is 200
    And the location results include "London, England"

    Examples:
      | query  |
      | lOnDoN |
      | LONDON |

  Scenario: Leading and trailing whitespace is ignored
    When I search locations for "   London  "
    Then the response status is 200
    And the location results include "London, England"

  Scenario: Names with non-ASCII characters can be found
    When I search locations for "zür"
    Then the response status is 200
    And the location results include "Zürich, Zurich"

  Scenario: No match is an empty list, not an error
    When I search locations for "Xyzzyville"
    Then the response status is 200
    And the location results list is empty

  Scenario: The number of suggestions is capped
    Given Open-Meteo knows 12 locations named "Springfield"
    When I search locations for "Spring"
    Then the response status is 200
    And the location results list has at most 10 entries

  @validation
  Scenario Outline: Unusable queries are rejected with a helpful error
    When I search locations for "<query>"
    Then the response status is 400
    And the error code is "INVALID_QUERY"
    And the error message is a non-empty string
    And Open-Meteo was not called

    Examples:
      | query                     |
      |                           |
      | L                         |
      | <script>alert(1)</script> |
      | London; DROP TABLE        |

  @validation
  Scenario: A whitespace-only query is rejected
    When I search locations for "    "
    Then the response status is 400
    And the error code is "INVALID_QUERY"

  @validation
  Scenario: A missing query parameter is rejected
    When I search locations without a query
    Then the response status is 400
    And the error code is "INVALID_QUERY"

  @resilience
  Scenario: Geocoding outage is reported as an upstream failure
    Given the Open-Meteo "geocoding" endpoint fails with "error"
    When I search locations for "London"
    Then the response status is 502
    And the error code is "UPSTREAM_ERROR"
    And the error message does not leak upstream details
