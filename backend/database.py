from django.db import connection


def fetch_one(sql, params=None):
    """
    Execute a SQL query and return one record.

    The returned record is converted into a dictionary.
    """

    with connection.cursor() as cursor:

        cursor.execute(sql, params or [])

        row = cursor.fetchone()

        if row is None:
            return None

        columns = [
            column[0]
            for column in cursor.description
        ]

        return dict(zip(columns, row))


def fetch_all(sql, params=None):
    """
    Execute a SQL query and return multiple records.
    """

    with connection.cursor() as cursor:

        cursor.execute(sql, params or [])

        columns = [
            column[0]
            for column in cursor.description
        ]

        rows = cursor.fetchall()

        return [
            dict(zip(columns, row))
            for row in rows
        ]


def execute(sql, params=None):
    """
    Execute an INSERT, UPDATE or DELETE statement
    that does not return records.
    """

    with connection.cursor() as cursor:

        cursor.execute(sql, params or [])

        return cursor.rowcount