import { Text } from "@mantine/core";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import classes from "../../common/TextLink.module.css";

function NoDatabaseWarning() {
  const { t } = useTranslation();

  return (
    <>
      <Text>{t("Board.Database.NoReference1")}</Text>
      <Text>
        {t("Board.Database.NoReference2")}{" "}
        <Link className={classes.link} to="/databases">
          {t("Board.Database.SelectReference")}
        </Link>{" "}
        {t("Board.Database.NoReference3")}
      </Text>
    </>
  );
}

export default NoDatabaseWarning;
