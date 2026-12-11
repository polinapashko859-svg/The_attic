'use strict';

const lengthChecks = [
  ['sketch_title_length_check', '"title" IS NOT NULL AND char_length("title") BETWEEN 3 AND 50'],
  ['sketch_content_length_check', '"content" IS NOT NULL AND char_length("content") BETWEEN 1 AND 500'],
  ['sketch_author_length_check', '"author" IS NOT NULL AND char_length("author") BETWEEN 2 AND 30'],
  ['sketch_paper_type_length_check', '"paperType" IS NOT NULL AND char_length("paperType") BETWEEN 1 AND 30'],
  ['comment_author_length_check', '"author" IS NOT NULL AND char_length("author") BETWEEN 2 AND 30'],
  ['comment_text_length_check', '"text" IS NOT NULL AND char_length("text") BETWEEN 1 AND 500'],
  ['message_from_user_length_check', '"fromUser" IS NOT NULL AND char_length("fromUser") BETWEEN 1 AND 30'],
  ['message_to_user_length_check', '"toUser" IS NOT NULL AND char_length("toUser") BETWEEN 1 AND 30'],
  ['message_text_length_check', '"messageText" IS NOT NULL AND char_length("messageText") BETWEEN 1 AND 1000']
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      const [invalidRows] = await queryInterface.sequelize.query(`
      SELECT 'Sketches.title' AS field, "id" FROM "Sketches"
      WHERE "title" IS NULL OR char_length("title") NOT BETWEEN 3 AND 50
      UNION ALL
      SELECT 'Sketches.content', "id" FROM "Sketches"
      WHERE "content" IS NULL OR char_length("content") NOT BETWEEN 1 AND 500
      UNION ALL
      SELECT 'Sketches.author', "id" FROM "Sketches"
      WHERE "author" IS NULL OR char_length("author") NOT BETWEEN 2 AND 30
      UNION ALL
      SELECT 'Sketches.paperType', "id" FROM "Sketches"
      WHERE "paperType" IS NULL OR char_length("paperType") NOT BETWEEN 1 AND 30
      UNION ALL
      SELECT 'Comments.author', "id" FROM "Comments"
      WHERE "author" IS NULL OR char_length("author") NOT BETWEEN 2 AND 30
      UNION ALL
      SELECT 'Comments.text', "id" FROM "Comments"
      WHERE "text" IS NULL OR char_length("text") NOT BETWEEN 1 AND 500
      UNION ALL
      SELECT 'Messages.fromUser', "id" FROM "Messages"
      WHERE "fromUser" IS NULL OR char_length("fromUser") NOT BETWEEN 1 AND 30
      UNION ALL
      SELECT 'Messages.toUser', "id" FROM "Messages"
      WHERE "toUser" IS NULL OR char_length("toUser") NOT BETWEEN 1 AND 30
      UNION ALL
      SELECT 'Messages.messageText', "id" FROM "Messages"
      WHERE "messageText" IS NULL OR char_length("messageText") NOT BETWEEN 1 AND 1000
      LIMIT 10
      `, { transaction });

      if (invalidRows.length > 0) {
        const rows = invalidRows.map(({ field, id }) => `${field} (id=${id})`).join(', ');
        throw new Error(`Cannot add text length limits; fix existing rows first: ${rows}`);
      }

      await queryInterface.changeColumn('Sketches', 'title', {
        type: Sequelize.STRING(50),
        allowNull: false
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'content', {
        type: Sequelize.STRING(500),
        allowNull: false
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'author', {
        type: Sequelize.STRING(30),
        allowNull: false
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'paperType', {
        type: Sequelize.STRING(30),
        allowNull: false
      }, { transaction });

      for (const [name, expression] of lengthChecks) {
        const table = name.startsWith('sketch_')
          ? 'Sketches'
          : name.startsWith('comment_')
            ? 'Comments'
            : 'Messages';
        await queryInterface.sequelize.query(
          `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" CHECK (${expression})`,
          { transaction }
        );
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      for (const [name] of [...lengthChecks].reverse()) {
        const table = name.startsWith('sketch_')
          ? 'Sketches'
          : name.startsWith('comment_')
            ? 'Comments'
            : 'Messages';
        await queryInterface.sequelize.query(
          `ALTER TABLE "${table}" DROP CONSTRAINT "${name}"`,
          { transaction }
        );
      }

      await queryInterface.changeColumn('Sketches', 'title', {
        type: Sequelize.STRING,
        allowNull: true
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'content', {
        type: Sequelize.TEXT,
        allowNull: true
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'author', {
        type: Sequelize.STRING,
        allowNull: true
      }, { transaction });
      await queryInterface.changeColumn('Sketches', 'paperType', {
        type: Sequelize.STRING,
        allowNull: true,
        defaultValue: 'parchment'
      }, { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
};
