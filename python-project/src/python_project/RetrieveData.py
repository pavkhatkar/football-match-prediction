import pandas as pd
from sklearn.linear_model import LogisticRegression

match_data = pd.read_csv("python-project/data/PL2526.csv")


def adjust_result(venue, final_result):
    if final_result == "D":
        return "D"
    elif venue == "H":
        if final_result == "H":
            return "W"
        else:
            return "L"
    else:
        if final_result == "A":
            return "W"
        else:
            return "L"


def calc_score(final_result):
    if final_result == "W":
        return 3
    elif final_result == "D":
        return 0
    else:
        return -1


def calc_points(team, matches):
    points = 0

    for _, match in matches.iterrows():

        if match["HomeTeam"] == team:
            result = adjust_result("H", match["FTR"])
            points = points + calc_score(result)

        elif match["AwayTeam"] == team:
            result = adjust_result("A", match["FTR"])
            points = points + calc_score(result)

    return points


# Calculate points for every historical match

home_points = []
away_points = []

for _, match in match_data.iterrows():
    home_points.append(calc_points(match["HomeTeam"], match_data))
    away_points.append(calc_points(match["AwayTeam"], match_data))

X = pd.DataFrame({
    "B365H": match_data["B365H"],
    "B365D": match_data["B365D"],
    "B365A": match_data["B365A"],
    "home_points": home_points,
    "away_points": away_points
})

y = match_data["FTR"]

model = LogisticRegression(max_iter=1000)

model.fit(X, y)


home_team = input("Enter home team: ")
away_team = input("Enter away team: ")

home_odds = float(input("Enter home win odds: "))
draw_odds = float(input("Enter draw odds: "))
away_odds = float(input("Enter away win odds: "))

home_points = calc_points(home_team, match_data)
away_points = calc_points(away_team, match_data)

new_match = pd.DataFrame({
    "B365H": [home_odds],
    "B365D": [draw_odds],
    "B365A": [away_odds],
    "home_points": [home_points],
    "away_points": [away_points]
})

prediction = model.predict(new_match)
probabilities = model.predict_proba(new_match)

print("Prediction:", prediction)
print("Probabilities:", probabilities)
